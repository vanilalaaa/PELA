import { describe, expect, it } from 'vitest';
import type { OutboxFate } from '../../../core/application/outboxFate';
import { draftHash, type DraftAck, type DraftUpsertPayload } from '../../sync/application/draftSync';
import { applyDraftSyncFate, type DraftOutboxRow, type DraftSyncState } from './draftSyncFate';

const payload = (text: string, over: Partial<DraftUpsertPayload> = {}): DraftUpsertPayload => ({
  draftId: 'd1', promptSource: 'freeform', promptQuestionId: null, ragCacheId: null, title: '', text, baseUpdatedAt: null, ...over,
});
const AT = '2026-12-25T02:00:00.000Z';
const done = (status: 'accepted' | 'duplicate' | 'conflict' = 'accepted'): OutboxFate => ({ kind: 'done', status, outcome: { updatedAt: AT } });

function memory(row: DraftOutboxRow | null) {
  const s = { row, acks: {} as Record<string, DraftAck | null> };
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
  };
  return { s, state };
}

describe('applyDraftSyncFate (K31)', () => {
  it('ghi xong (kể cả conflict: máy thắng): bỏ dòng outbox, nhớ bản server đã xác nhận', async () => {
    for (const status of ['accepted', 'duplicate', 'conflict'] as const) {
      const { s, state } = memory({ op: 'upsert', payload: payload('a'), status: 'pending' });
      await applyDraftSyncFate(state, 'u', { op: 'upsert', payload: payload('a') }, done(status));
      expect(s.row).toBeNull();
      expect(s.acks.d1).toEqual({ updatedAt: AT, hash: draftHash('', 'a') });
    }
  });

  it('người học sửa thêm trong lúc gửi: giữ bản mới để gửi tiếp với base mới', async () => {
    const { s, state } = memory({ op: 'upsert', payload: payload('a b'), status: 'pending' });
    await applyDraftSyncFate(state, 'u', { op: 'upsert', payload: payload('a') }, done());
    expect(s.row).toEqual({ op: 'upsert', payload: payload('a b', { baseUpdatedAt: AT }), status: 'pending' });
    expect(s.acks.d1?.hash).toBe(draftHash('', 'a'));
  });

  it('bỏ nháp trong lúc gửi nội dung: giữ lệnh xóa', async () => {
    const { s, state } = memory({ op: 'delete', payload: { draftId: 'd1' }, status: 'pending' });
    await applyDraftSyncFate(state, 'u', { op: 'upsert', payload: payload('a') }, done());
    expect(s.row?.op).toBe('delete');
  });

  it('bị từ chối hẳn: giữ dòng kèm trạng thái rejected, nháp trên máy không đụng; lỗi tạm thì giữ nguyên', async () => {
    const a = memory({ op: 'upsert', payload: payload('a'), status: 'pending' });
    await applyDraftSyncFate(a.state, 'u', { op: 'upsert', payload: payload('a') }, { kind: 'drop', code: 'DRAFT_LIMIT_REACHED', details: null });
    expect(a.s.row?.status).toBe('rejected');
    const b = memory({ op: 'upsert', payload: payload('a'), status: 'pending' });
    await applyDraftSyncFate(b.state, 'u', { op: 'upsert', payload: payload('a') }, { kind: 'retry', code: 'SERVICE_UNAVAILABLE' });
    await applyDraftSyncFate(b.state, 'u', { op: 'upsert', payload: payload('a') }, { kind: 'unanswered' });
    expect(b.s.row?.status).toBe('pending');
    expect(b.s.acks).toEqual({});
  });

  it('lệnh xóa xong: bỏ dòng và bản đã xác nhận; nháp được tạo lại trong lúc gửi thì giữ', async () => {
    const a = memory({ op: 'delete', payload: { draftId: 'd1' }, status: 'pending' });
    await applyDraftSyncFate(a.state, 'u', { op: 'delete', payload: { draftId: 'd1' } }, done('duplicate'));
    expect(a.s.row).toBeNull();
    expect(a.s.acks).toEqual({ d1: null });
    const b = memory({ op: 'upsert', payload: payload('lại'), status: 'pending' });
    await applyDraftSyncFate(b.state, 'u', { op: 'delete', payload: { draftId: 'd1' } }, done());
    expect(b.s.row?.op).toBe('upsert');
  });
});
