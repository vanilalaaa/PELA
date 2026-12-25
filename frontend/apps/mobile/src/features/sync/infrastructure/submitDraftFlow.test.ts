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
    { lesson: noop, challenge: noop, listening: noop, report: noop, writingDraft: (u, sent, fate) => applyDraftSyncFate(createWatermelonDraftSyncState(getDb), u, sent, fate) },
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
  const serverStatus = async (id: string) => (await writing.getSubmission(id)).status;
  return { server, serverDrafts, drafts, writing, rejections, sync, tick, outboxRows, submit, serverStatus };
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
});
