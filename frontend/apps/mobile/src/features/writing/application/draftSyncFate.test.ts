import { describe, expect, it } from 'vitest';
import type { OutboxFate } from '../../../core/application/outboxFate';
import { draftHash, type DraftAck, type DraftUpsertPayload } from '../../sync/application/draftSync';
import { applyDraftSyncFate, planSubmittedDraft, type DraftOutboxRow, type DraftSyncState, type SubmittedDraftPlan } from './draftSyncFate';
import type { WritingDraft } from './drafts';

const payload = (text: string, over: Partial<DraftUpsertPayload> = {}): DraftUpsertPayload => ({
  draftId: 'd1', promptSource: 'freeform', promptQuestionId: null, ragCacheId: null, title: '', text, baseUpdatedAt: null, ...over,
});
const AT = '2026-12-25T02:00:00.000Z';
const DEPS = { ids: { newId: () => 'd2' }, now: () => new Date(AT), submittedText: async () => 'bài' };
const done = (status: 'accepted' | 'duplicate' | 'conflict' = 'accepted'): OutboxFate => ({ kind: 'done', status, outcome: { updatedAt: AT } });

function memory(row: DraftOutboxRow | null) {
  const s = { row, acks: {} as Record<string, DraftAck | null>, draft: null as WritingDraft | null, plan: null as SubmittedDraftPlan | null };
  const state: DraftSyncState = {
    async update(_u, _id, decide) {
      const a = decide(s.row);
      if (!s.row || a.kind === 'keep') return;
      if (a.kind === 'remove') s.row = null;
      else if (a.kind === 'reject') s.row = { ...s.row, status: 'rejected' };
      else s.row = { ...s.row, payload: { ...(s.row.payload as DraftUpsertPayload), baseUpdatedAt: a.baseUpdatedAt } };
    },
    async setAck(_u, id, ack) {
      s.acks[id] = ack;
    },
    async takeOverSubmitted(_u, _id, decide) {
      s.plan = decide(s.draft);
    },
  };
  return { s, state };
}

describe('applyDraftSyncFate (K31)', () => {
  it('ghi xong (kể cả conflict: máy thắng): bỏ dòng outbox, nhớ bản server đã xác nhận', async () => {
    for (const status of ['accepted', 'duplicate', 'conflict'] as const) {
      const { s, state } = memory({ op: 'upsert', payload: payload('a'), status: 'pending' });
      await applyDraftSyncFate(state, DEPS, 'u', { op: 'upsert', payload: payload('a') }, done(status));
      expect(s.row).toBeNull();
      expect(s.acks.d1).toEqual({ updatedAt: AT, hash: draftHash('', 'a') });
    }
  });

  it('người học sửa thêm trong lúc gửi: giữ bản mới để gửi tiếp với base mới', async () => {
    const { s, state } = memory({ op: 'upsert', payload: payload('a b'), status: 'pending' });
    await applyDraftSyncFate(state, DEPS, 'u', { op: 'upsert', payload: payload('a') }, done());
    expect(s.row).toEqual({ op: 'upsert', payload: payload('a b', { baseUpdatedAt: AT }), status: 'pending' });
    expect(s.acks.d1?.hash).toBe(draftHash('', 'a'));
  });

  it('bỏ nháp trong lúc gửi nội dung: giữ lệnh xóa', async () => {
    const { s, state } = memory({ op: 'delete', payload: { draftId: 'd1' }, status: 'pending' });
    await applyDraftSyncFate(state, DEPS, 'u', { op: 'upsert', payload: payload('a') }, done());
    expect(s.row?.op).toBe('delete');
  });

  it('bị từ chối hẳn: giữ dòng kèm trạng thái rejected, nháp trên máy không đụng; lỗi tạm thì giữ nguyên', async () => {
    const a = memory({ op: 'upsert', payload: payload('a'), status: 'pending' });
    await applyDraftSyncFate(a.state, DEPS, 'u', { op: 'upsert', payload: payload('a') }, { kind: 'drop', code: 'DRAFT_LIMIT_REACHED', details: null });
    expect(a.s.row?.status).toBe('rejected');
    const b = memory({ op: 'upsert', payload: payload('a'), status: 'pending' });
    await applyDraftSyncFate(b.state, DEPS, 'u', { op: 'upsert', payload: payload('a') }, { kind: 'retry', code: 'SERVICE_UNAVAILABLE' });
    await applyDraftSyncFate(b.state, DEPS, 'u', { op: 'upsert', payload: payload('a') }, { kind: 'unanswered' });
    expect(b.s.row?.status).toBe('pending');
    expect(b.s.acks).toEqual({});
  });

  it('lệnh xóa xong: bỏ dòng và bản đã xác nhận; nháp được tạo lại trong lúc gửi thì giữ', async () => {
    const a = memory({ op: 'delete', payload: { draftId: 'd1' }, status: 'pending' });
    await applyDraftSyncFate(a.state, DEPS, 'u', { op: 'delete', payload: { draftId: 'd1' } }, done('duplicate'));
    expect(a.s.row).toBeNull();
    expect(a.s.acks).toEqual({ d1: null });
    const b = memory({ op: 'upsert', payload: payload('lại'), status: 'pending' });
    await applyDraftSyncFate(b.state, DEPS, 'u', { op: 'delete', payload: { draftId: 'd1' } }, done());
    expect(b.s.row?.op).toBe('upsert');
  });

  it('lưu vào id đã là bài nộp (DRAFT_ALREADY_SUBMITTED): coi là đã nộp, bỏ dòng outbox và bản đã xác nhận, không đánh dấu từ chối', async () => {
    const a = memory({ op: 'upsert', payload: payload('bài'), status: 'pending' });
    a.s.draft = local('bài');
    await applyDraftSyncFate(a.state, DEPS, 'u', { op: 'upsert', payload: payload('bài') }, { kind: 'drop', code: 'DRAFT_ALREADY_SUBMITTED', details: { status: 'pending' } });
    expect(a.s.plan).toEqual({ kind: 'submitted', snapshot: { ...local('bài'), status: 'submitted', updatedAt: AT }, fork: null });
    expect(a.s.row).toBeNull();
    expect(a.s.acks).toEqual({ d1: null });
  });
});

const local = (text: string, over: Partial<WritingDraft> = {}): WritingDraft => ({
  draftId: 'd1', userId: 'u', submissionId: 'd1', prompt: null, topic: null, title: null, text, wordCount: text.split(' ').length,
  status: 'editing', createdAt: '2026-12-25T01:00:00.000Z', updatedAt: '2026-12-25T01:00:00.000Z', ...over,
});

describe('planSubmittedDraft (lưu nháp vào id đã là bài nộp)', () => {
  it('chữ trên máy đúng chữ đã nộp: nháp thành bản chụp, không tách nháp mới', () => {
    expect(planSubmittedDraft(local('one two', { status: 'quotaHeld' }), 'one two', DEPS)).toEqual({
      kind: 'submitted', snapshot: { ...local('one two'), status: 'submitted', updatedAt: AT }, fork: null,
    });
  });

  it('chỉ khác khoảng trắng đầu cuối (server cắt khi nhận bài): vẫn là bài đã nộp, không tách nháp mới', () => {
    for (const text of ['one two ', 'one two\n', ' one two \n']) {
      expect(planSubmittedDraft(local(text), 'one two', DEPS)).toMatchObject({ kind: 'submitted', snapshot: { status: 'submitted' }, fork: null });
    }
  });

  it('người học sửa sau lần nộp: bản chụp mang chữ đã nộp, chữ trên máy thành nháp mới id mới', () => {
    expect(planSubmittedDraft(local('one two three', { title: 'New' }), 'one two', DEPS)).toEqual({
      kind: 'submitted',
      snapshot: { ...local('one two', { title: 'New' }), wordCount: 2, status: 'submitted', updatedAt: AT },
      fork: { ...local('one two three', { title: 'New' }), draftId: 'd2', submissionId: 'd2', createdAt: AT, updatedAt: AT },
    });
  });

  it('không đọc được chữ đã nộp: vẫn giữ chữ trên máy thành nháp mới', () => {
    const plan = planSubmittedDraft(local('one two'), null, DEPS);
    expect(plan).toMatchObject({ kind: 'submitted', snapshot: { draftId: 'd1', text: 'one two', status: 'submitted' }, fork: { draftId: 'd2', text: 'one two' } });
  });

  it('nháp không còn trên máy hoặc đã là bản chụp: không làm gì', () => {
    expect(planSubmittedDraft(null, 'x', DEPS)).toEqual({ kind: 'none' });
    expect(planSubmittedDraft(local('x', { status: 'submitted' }), 'x', DEPS)).toEqual({ kind: 'none' });
  });
});
