import { describe, expect, it, vi } from 'vitest';
import type { WritingDraft } from './drafts';
import { submitDraft } from './submitDraft';

const DRAFT: WritingDraft = {
  draftId: 'd1',
  userId: 'u1',
  submissionId: 's1',
  prompt: null,
  topic: null,
  title: null,
  text: '',
  wordCount: 0,
  status: 'editing',
  createdAt: '2026-12-11T00:00:00.000Z',
  updatedAt: '2026-12-11T00:00:00.000Z',
};

function deps(submit: () => Promise<unknown>) {
  const writing = { submitForPrompt: vi.fn(submit) };
  const drafts = {
    saveDraft: vi.fn(async (d: WritingDraft, text: string) => ({ ...d, text })),
    holdForQuota: vi.fn(async (d: WritingDraft, text: string) => ({ ...d, text, status: 'quotaHeld' as const })),
    markSubmitted: vi.fn(async (d: WritingDraft, text: string) => ({ ...d, text, status: 'submitted' as const })),
    forgetDeletedDraft: vi.fn(async () => undefined),
  };
  return { writing, drafts };
}

describe('submitDraft: nộp bài từ màn Soạn bài', () => {
  it('202: nháp thành bản chụp đã nộp (GAP-10), trả kết quả', async () => {
    const { writing, drafts } = deps(async () => ({ submissionId: 's1', status: 'pending' }));
    const r = await submitDraft(writing as never, drafts, DRAFT, 'some text', true);
    expect(r).toEqual({ kind: 'submitted', result: { submissionId: 's1', status: 'pending' } });
    expect(writing.submitForPrompt).toHaveBeenCalledWith('s1', null, 'some text', null);
    expect(drafts.markSubmitted).toHaveBeenCalledWith(DRAFT, 'some text');
  });

  it('409 DRAFT_DELETED (API-91): bỏ bản trên máy, không lưu lại nháp đã bị xóa', async () => {
    const { writing, drafts } = deps(async () => {
      throw { status: 409, code: 'DRAFT_DELETED' };
    });
    const r = await submitDraft(writing as never, drafts, DRAFT, 'some text', true);
    expect(r).toEqual({ kind: 'draftDeleted', error: { kind: 'draftDeleted' } });
    expect(drafts.forgetDeletedDraft).toHaveBeenCalledWith('u1', 'd1');
    expect(drafts.saveDraft).not.toHaveBeenCalled();
    expect(drafts.markSubmitted).not.toHaveBeenCalled();
  });

  it('409 DRAFT_DELETED: bỏ bản trên máy lỗi vẫn báo nháp đã bị xóa, không lưu lại', async () => {
    const { writing, drafts } = deps(async () => {
      throw { status: 409, code: 'DRAFT_DELETED' };
    });
    drafts.forgetDeletedDraft.mockRejectedValueOnce(new Error('db'));
    const r = await submitDraft(writing as never, drafts, DRAFT, 'some text', true);
    expect(r.kind).toBe('draftDeleted');
    expect(drafts.saveDraft).not.toHaveBeenCalled();
  });

  it('mất mạng: không gọi server, lưu nháp', async () => {
    const { writing, drafts } = deps(async () => ({}));
    const r = await submitDraft(writing as never, drafts, DRAFT, 'some text', false);
    expect(writing.submitForPrompt).not.toHaveBeenCalled();
    expect(r).toMatchObject({ kind: 'failed', error: { kind: 'offline' }, draft: { text: 'some text' } });
  });

  it('429: giữ nháp cùng submissionId, trả hạn mức và giờ mở lại', async () => {
    const { writing, drafts } = deps(async () => {
      throw { status: 429, code: 'WRITING_QUOTA_EXCEEDED', details: { dailyLimit: 5, resetsAt: '2026-12-12T00:00:00Z' } };
    });
    const r = await submitDraft(writing as never, drafts, DRAFT, 'some text', true);
    expect(r).toMatchObject({ kind: 'quota', dailyLimit: 5, resetsAt: '2026-12-12T00:00:00Z', draft: { submissionId: 's1', status: 'quotaHeld' } });
    expect(drafts.markSubmitted).not.toHaveBeenCalled();
  });

  it('422 số từ: giữ chữ, trả chi tiết', async () => {
    const { writing, drafts } = deps(async () => {
      throw { status: 422, code: 'WORD_COUNT_OUT_OF_RANGE', details: { wordCount: 10, minWords: 50, maxWords: 100 } };
    });
    const r = await submitDraft(writing as never, drafts, DRAFT, 'short text', true);
    expect(r).toMatchObject({ kind: 'failed', error: { kind: 'wordCount', wordCount: 10, minWords: 50, maxWords: 100 } });
    expect(drafts.saveDraft).toHaveBeenCalled();
  });

  it('lỗi khi ô trống: không tạo nháp rỗng', async () => {
    const { writing, drafts } = deps(async () => {
      throw { status: 0, code: 'NETWORK_ERROR' };
    });
    const r = await submitDraft(writing as never, drafts, DRAFT, '   ', true);
    expect(r).toMatchObject({ kind: 'failed', error: { kind: 'network' } });
    expect(drafts.saveDraft).not.toHaveBeenCalled();
  });

  it('202 mà lưu bản chụp lỗi: vẫn là đã nộp', async () => {
    const { writing, drafts } = deps(async () => ({ submissionId: 's1', status: 'pending' }));
    drafts.markSubmitted.mockRejectedValueOnce(new Error('db'));
    await expect(submitDraft(writing as never, drafts, DRAFT, 'x', true)).resolves.toMatchObject({ kind: 'submitted' });
  });
});
