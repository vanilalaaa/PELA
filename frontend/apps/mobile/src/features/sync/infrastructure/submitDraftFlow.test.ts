import { Q } from '@nozbe/watermelondb';
import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { learningModel } from '../../../core/infrastructure/fakeServer/learningModel';
import type { Outbox } from '../../../core/infrastructure/database/models';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { applyDraftSyncFate, createWritingDraftUseCases, createWritingUseCases, submitDraft } from '../../writing/application';
import { createApiWritingRepository } from '../../writing/infrastructure/ApiWritingRepository';
import { createWatermelonDraftSyncState } from '../../writing/infrastructure/draftOutbox';
import { writingDraftModel } from '../../writing/infrastructure/mock/writingDraftModel';
import { WRITING_FIXTURE, WRITING_SCENARIOS, registerWritingHandlers } from '../../writing/infrastructure/mock/writingHandlers';
import { createWatermelonWritingDraftStore } from '../../writing/infrastructure/WatermelonWritingDraftStore';
import { createSyncOutbox } from '../application/outboxRecords';
import { pullChanges } from '../application/syncPull';
import { pushOutbox } from '../application/syncPush';
import { createApiSyncPullSource } from './ApiSyncPullSource';
import { createApiSyncPushSource } from './ApiSyncPushSource';
import { registerSyncPullHandlers } from './mock/syncPullHandlers';
import { registerSyncPushHandlers } from './mock/syncPushHandlers';
import { createWatermelonOutboxRows } from './WatermelonOutboxRows';
import { createWatermelonSyncRejections } from './WatermelonSyncRejections';
import { createWatermelonSyncStore } from './WatermelonSyncStore';

const A = '6f1c2a3b-0000-4000-8000-00000000000a';
/** Bài tự do đủ số từ tối thiểu (`freeformMinWords` = 20). */
const ESSAY = Array.from({ length: 25 }, (_, i) => `word${i}`).join(' ');

async function setup() {
  let clock = Date.parse('2026-12-25T03:00:00Z');
  const tick = (ms = 60_000) => (clock += ms);
  const server = createFakeServer({ now: () => clock });
  registerSyncPullHandlers(server, { model: learningModel(server), learnerLevel: () => 'A2' });
  registerSyncPushHandlers(server);
  registerWritingHandlers(server, { learnerLevel: () => 'A2', learnerInterests: () => [] });
  const serverDrafts = writingDraftModel(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(A));
  const db = createTestDatabase();
  const getDb = async () => db;
  let n = 0;
  const ids = { newId: () => `d0000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
  const drafts = createWritingDraftUseCases(createWatermelonWritingDraftStore(getDb), ids, () => new Date(clock));
  const writing = createWritingUseCases(createApiWritingRepository(client));
  const rejections = createWatermelonSyncRejections(getDb);
  const noop = async () => undefined;
  const outbox = createSyncOutbox(
    createWatermelonOutboxRows(getDb),
    { lesson: noop, challenge: noop, listening: noop, report: noop, writingDraft: (u, sent, fate) => applyDraftSyncFate(createWatermelonDraftSyncState(getDb), { ids, now: () => new Date(clock), submittedText: async (_u, id) => (await writing.getSubmission(id)).submittedText }, u, sent, fate) },
    rejections,
  );
  const pushDeps = { source: createApiSyncPushSource(client), outbox, deviceId: { get: async () => 'device-1' }, isCurrentUser: (u: string) => u === A };
  const pullDeps = {
    source: createApiSyncPullSource(client),
    isCurrentUser: (u: string) => u === A,
    store: createWatermelonSyncStore(getDb, { newId: ids.newId, now: () => new Date(clock), notices: rejections }),
  };
  const sync = async () => {
    await pushOutbox(pushDeps, A);
    await pullChanges(pullDeps, A);
  };
  const outboxRows = async () =>
    (await db.get<Outbox>('outbox').query(Q.where('user_id', A), Q.where('entity_table', 'writing_draft')).fetch()).map((o) => ({ id: o.entityId, op: o.operation }));
  const submit = (d: Parameters<typeof submitDraft>[2], text = ESSAY) => submitDraft(writing, drafts, d, text, true);
  // Bài tới server và được nhận, nhưng phản hồi mất trên đường về (app coi là lỗi mạng, giữ nháp).
  const lossy: Pick<typeof writing, 'submitForPrompt'> = {
    submitForPrompt: async (...args) => {
      await writing.submitForPrompt(...args);
      throw new TypeError('Network request failed');
    },
  };
  const submitLosingResponse = (d: Parameters<typeof submitDraft>[2], text = ESSAY) => submitDraft(lossy, drafts, d, text, true);
  const serverStatus = async (id: string) => (await writing.getSubmission(id)).status;
  return { server, serverDrafts, drafts, writing, rejections, sync, tick, outboxRows, submit, submitLosingResponse, serverStatus };
}

describe('nộp nháp với submissionId = draftId (openapi, GAP-142)', () => {
  it('nộp nháp mới chưa đồng bộ: bài nộp mang id nháp, outbox không còn gì, đồng bộ không bị từ chối', async () => {
    const { serverDrafts, drafts, rejections, sync, outboxRows, submit, serverStatus } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'short start');
    const r = await submit(d);
    expect(r).toMatchObject({ kind: 'submitted', result: { submissionId: d.draftId } });
    expect(await outboxRows()).toEqual([]);
    await sync();
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await serverStatus(d.draftId)).toBe('pending');
    expect(await rejections.list(A)).toEqual([]);
  });

  it('nộp nháp đã đồng bộ: server đổi chính dòng nháp thành bài nộp, không còn nháp, không có lệnh xóa', async () => {
    const { serverDrafts, drafts, rejections, sync, outboxRows, submit } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'first version');
    await sync();
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([d.draftId]);
    await submit(d);
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await outboxRows()).toEqual([]);
    await sync();
    expect(await rejections.list(A)).toEqual([]);
    expect(await drafts.listDrafts(A)).toEqual([]);
  });

  it('nộp khi còn lệnh lưu chờ trong outbox: bỏ lệnh đó, không gửi lên bài đã nộp', async () => {
    const { serverDrafts, drafts, rejections, sync, tick, outboxRows, submit } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'first version');
    await sync();
    tick();
    const edited = await drafts.saveDraft(d, 'edited offline');
    expect(await outboxRows()).toEqual([{ id: d.draftId, op: 'update' }]);
    await submit(edited);
    expect(await outboxRows()).toEqual([]);
    await sync();
    expect(await rejections.list(A)).toEqual([]);
    expect(serverDrafts.list(A)).toEqual([]);
  });

  it('bị 429 rồi nộp lại khi có lượt: server chỉ có một dòng nháp, máy không có nháp trùng; nộp lại cùng id được nhận', async () => {
    const { server, serverDrafts, drafts, rejections, sync, tick, outboxRows, submit, serverStatus } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'first version');
    await sync();

    server.setScenario(WRITING_SCENARIOS.quotaExceeded, true);
    const held = await submit(d);
    expect(held.kind).toBe('quota');
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([d.draftId]);
    await sync();
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([d.draftId]);
    const local = await drafts.listDrafts(A);
    expect(local.map((x) => [x.draftId, x.status])).toEqual([[d.draftId, 'quotaHeld']]);
    expect(await rejections.list(A)).toEqual([]);

    server.setScenario(WRITING_SCENARIOS.quotaExceeded, false);
    tick();
    const again = await submit(local[0]!);
    expect(again).toMatchObject({ kind: 'submitted', result: { submissionId: d.draftId } });
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await outboxRows()).toEqual([]);
    await sync();
    expect(await rejections.list(A)).toEqual([]);
    expect(await drafts.listDrafts(A)).toEqual([]);
    expect(await serverStatus(d.draftId)).toBe('pending');
  });

  it('chấm hỏng (GAP-10): tạo lại nháp mới id mới, đồng bộ lên server, nộp lại được', async () => {
    const { server, serverDrafts, drafts, rejections, sync, tick, submit, serverStatus } = await setup();
    const d = await drafts.saveDraft({ ...drafts.newDraft(A, null, null), title: 'My weekend' }, 'first version');
    await sync();
    await submit(d);

    server.setScenario(WRITING_SCENARIOS.gradeFailed, true);
    tick(WRITING_FIXTURE.settings.gradeDelayMs);
    expect(await serverStatus(d.draftId)).toBe('failed');
    server.setScenario(WRITING_SCENARIOS.gradeFailed, false);

    const restored = await drafts.settleSubmitted(A, d.draftId, 'failed');
    expect(restored).toMatchObject({ text: ESSAY, title: 'My weekend', prompt: null, status: 'editing' });
    expect(restored!.draftId).not.toBe(d.draftId);
    expect(restored!.submissionId).toBe(restored!.draftId);
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([restored!.draftId]);
    expect(await drafts.getDraft(A, d.draftId)).toBeNull();

    await sync();
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([restored!.draftId]);
    expect(await rejections.list(A)).toEqual([]);

    tick();
    const again = await submit(restored!);
    expect(again).toMatchObject({ kind: 'submitted', result: { submissionId: restored!.draftId } });
    expect(await serverStatus(restored!.draftId)).toBe('pending');
    await sync();
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await rejections.list(A)).toEqual([]);
  });

  it('hai màn cùng khôi phục bài chấm hỏng (Đang chấm và tab Đã nộp): chỉ một nháp mới, trên máy và trên server', async () => {
    const { server, serverDrafts, drafts, rejections, sync, tick, submit } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'first version');
    await submit(d);
    server.setScenario(WRITING_SCENARIOS.gradeFailed, true);
    tick(WRITING_FIXTURE.settings.gradeDelayMs);
    const both = await Promise.all([drafts.settleSubmitted(A, d.draftId, 'failed'), drafts.settleSubmitted(A, d.draftId, 'failed')]);
    server.setScenario(WRITING_SCENARIOS.gradeFailed, false);
    const made = both.filter((x) => x !== null);
    expect(made).toHaveLength(1);
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([made[0]!.draftId]);
    await sync();
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([made[0]!.draftId]);
    expect(await rejections.list(A)).toEqual([]);
  });

  it('mất phản hồi khi nộp: lệnh lưu sau đó bị DRAFT_ALREADY_SUBMITTED, app coi là đã nộp, không kẹt outbox, không báo lỗi', async () => {
    const { serverDrafts, drafts, rejections, sync, outboxRows, submitLosingResponse, serverStatus } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'first version');
    const r = await submitLosingResponse(d);
    expect(r.kind).toBe('failed');
    expect(await serverStatus(d.draftId)).toBe('pending');
    expect(await outboxRows()).toEqual([{ id: d.draftId, op: 'update' }]);

    await sync();
    expect(await outboxRows()).toEqual([]);
    expect(await rejections.list(A)).toEqual([]);
    expect(await drafts.listDrafts(A)).toEqual([]);
    expect(await drafts.getDraft(A, d.draftId)).toMatchObject({ status: 'submitted', text: ESSAY });
    await sync();
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await rejections.list(A)).toEqual([]);
  });

  it.each([' ', '\n', ' \n'])('mất phản hồi khi nộp bài có khoảng trắng cuối %j: server cắt khi lưu, app vẫn coi là đã nộp, không sinh nháp trùng', async (tail) => {
    const { serverDrafts, drafts, writing, rejections, sync, outboxRows, submitLosingResponse } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'first version');
    expect((await submitLosingResponse(d, ESSAY + tail)).kind).toBe('failed');
    expect((await writing.getSubmission(d.draftId)).submittedText).toBe(ESSAY);

    await sync();
    await sync();
    expect(await drafts.listDrafts(A)).toEqual([]);
    expect(await outboxRows()).toEqual([]);
    expect(serverDrafts.list(A)).toEqual([]);
    expect(await rejections.list(A)).toEqual([]);
  });

  it('mất phản hồi khi nộp rồi sửa tiếp: phần sửa thành nháp mới id mới, đồng bộ lên server; bản chụp giữ chữ đã nộp', async () => {
    const { serverDrafts, drafts, rejections, sync, tick, outboxRows, submitLosingResponse } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'first version');
    const r = await submitLosingResponse(d);
    if (r.kind !== 'failed') throw new Error('expected failed');
    tick();
    await drafts.saveDraft(r.draft, `${ESSAY} extra`);

    await sync();
    const left = await drafts.listDrafts(A);
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ text: `${ESSAY} extra`, status: 'editing' });
    expect(left[0]!.draftId).not.toBe(d.draftId);
    expect(left[0]!.submissionId).toBe(left[0]!.draftId);
    expect(await drafts.getDraft(A, d.draftId)).toMatchObject({ status: 'submitted', text: ESSAY });
    expect(await rejections.list(A)).toEqual([]);

    await sync();
    expect(await outboxRows()).toEqual([]);
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([left[0]!.draftId]);
    expect((await drafts.listDrafts(A)).map((x) => x.draftId)).toEqual([left[0]!.draftId]);
    expect(await rejections.list(A)).toEqual([]);
  });

  it('bị 429 rồi bỏ nháp: server giả xóa cả dòng nháp lẫn bài đang giữ (không còn gì để chấm)', async () => {
    const { server, serverDrafts, drafts, writing, rejections, sync, outboxRows, submit } = await setup();
    const d = await drafts.saveDraft(drafts.newDraft(A, null, null), 'first version');
    server.setScenario(WRITING_SCENARIOS.quotaExceeded, true);
    expect((await submit(d)).kind).toBe('quota');
    server.setScenario(WRITING_SCENARIOS.quotaExceeded, false);
    expect(serverDrafts.list(A).map((x) => x.id)).toEqual([d.draftId]);
    expect(await writing.getSubmission(d.draftId)).toMatchObject({ status: 'draft' });

    expect(await drafts.discardDraft(A, d.draftId)).toBe(true);
    await sync();
    expect(await outboxRows()).toEqual([]);
    expect(serverDrafts.list(A)).toEqual([]);
    await expect(writing.getSubmission(d.draftId)).rejects.toBeDefined();
    expect(await rejections.list(A)).toEqual([]);
  });
});
