import { describe, expect, it } from 'vitest';
import { createWritingDraftUseCases, type WritingDraft, type WritingDraftStore } from './drafts';
import type { WritingPromptChoice } from './types';

const memoryStore = (): WritingDraftStore & { rows: Map<string, WritingDraft> } => {
  const rows = new Map<string, WritingDraft>();
  return {
    rows,
    list: async (userId) => [...rows.values()].filter((d) => d.userId === userId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    get: async (userId, id) => {
      const d = rows.get(id);
      return d && d.userId === userId ? d : null;
    },
    save: async (d) => void rows.set(d.draftId, d),
    remove: async (_userId, id) => void rows.delete(id),
  };
};

const sequentialIds = () => {
  let n = 0;
  return { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
};

const PROMPT: WritingPromptChoice = {
  promptSource: 'bank',
  promptText: 'Describe a trip you enjoyed.',
  cacheHit: false,
  questionId: '9a000000-0000-4000-8000-000000000001',
  minWords: 50,
  maxWords: 120,
};

describe('writing drafts', () => {
  it('newDraft sinh draftId và submissionId riêng, chưa lưu', async () => {
    const store = memoryStore();
    const uc = createWritingDraftUseCases(store, sequentialIds(), () => new Date('2026-12-10T01:00:00Z'));
    const d = uc.newDraft('u1', PROMPT, 'Travel');
    expect(d.draftId).not.toBe(d.submissionId);
    expect(d).toMatchObject({ userId: 'u1', prompt: PROMPT, topic: 'Travel', text: '', wordCount: 0, status: 'editing' });
    expect(store.rows.size).toBe(0);
  });

  it('saveDraft đếm từ bằng quy tắc chung và cập nhật thời điểm sửa', async () => {
    const store = memoryStore();
    let clock = new Date('2026-12-10T01:00:00Z');
    const uc = createWritingDraftUseCases(store, sequentialIds(), () => clock);
    const d = uc.newDraft('u1', null, null);
    clock = new Date('2026-12-10T01:05:00Z');
    const saved = await uc.saveDraft(d, "It's a well-known place.");
    expect(saved.wordCount).toBe(4);
    expect(saved.updatedAt).toBe('2026-12-10T01:05:00.000Z');
    expect(await uc.getDraft('u1', d.draftId)).toEqual(saved);
  });

  it('holdForQuota giữ nguyên submissionId để nộp lại ngày sau (BR-29); sửa tiếp vẫn giữ trạng thái', async () => {
    const store = memoryStore();
    const uc = createWritingDraftUseCases(store, sequentialIds(), () => new Date('2026-12-10T01:00:00Z'));
    const d = uc.newDraft('u1', PROMPT, 'Travel');
    const held = await uc.holdForQuota(d, 'word '.repeat(60));
    expect(held).toMatchObject({ status: 'quotaHeld', submissionId: d.submissionId, wordCount: 60 });
    const edited = await uc.saveDraft(held, 'word '.repeat(61));
    expect(edited.status).toBe('quotaHeld');
  });

  it('listDrafts chỉ trả nháp của người dùng, mới sửa nhất trước; discardDraft xóa nháp', async () => {
    const store = memoryStore();
    let clock = new Date('2026-12-10T01:00:00Z');
    const uc = createWritingDraftUseCases(store, sequentialIds(), () => clock);
    const a = await uc.saveDraft(uc.newDraft('u1', null, null), 'first');
    clock = new Date('2026-12-10T02:00:00Z');
    const b = await uc.saveDraft(uc.newDraft('u1', PROMPT, 'Travel'), 'second');
    await uc.saveDraft(uc.newDraft('u2', null, null), 'other user');
    expect((await uc.listDrafts('u1')).map((d) => d.draftId)).toEqual([b.draftId, a.draftId]);
    await uc.discardDraft('u1', a.draftId);
    expect((await uc.listDrafts('u1')).map((d) => d.draftId)).toEqual([b.draftId]);
  });
});
