import { describe, expect, it, vi } from 'vitest';
import { autoSaveWhenDeleted, canDiscardDraft, createDeletedDraftSaveOnce, createWritingDraftUseCases, discardWarnsQuotaHeld, isDraftDeleted, leaveDeletedNeedsConfirm, settleSubmittedDrafts, shouldSaveDraft, type WritingDraft, type WritingDraftStore } from './drafts';
import type { WritingPromptChoice } from './types';

const memoryStore = (): WritingDraftStore & { rows: Map<string, WritingDraft>; ops: string[] } => {
  const rows = new Map<string, WritingDraft>();
  const ops: string[] = [];
  return {
    rows,
    ops,
    list: async (userId) =>
      [...rows.values()].filter((d) => d.userId === userId && d.status !== 'submitted').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    findBySubmission: async (userId, submissionId) =>
      [...rows.values()].find((d) => d.userId === userId && d.submissionId === submissionId) ?? null,
    get: async (userId, id) => {
      const d = rows.get(id);
      return d && d.userId === userId ? d : null;
    },
    save: async (d, sync) => {
      rows.set(d.draftId, d);
      ops.push(`${sync}:${d.draftId}`);
    },
    remove: async (_userId, id) => {
      rows.delete(id);
      ops.push(`delete:${id}`);
    },
    restoreSnapshot: async (userId, submissionId, restore) => {
      const snapshot = [...rows.values()].find((d) => d.userId === userId && d.submissionId === submissionId && d.status === 'submitted');
      if (!snapshot) return null;
      const restored = restore(snapshot);
      rows.delete(snapshot.draftId);
      rows.set(restored.draftId, restored);
      ops.push(`upsert:${restored.draftId}`, `local:${snapshot.draftId}`);
      return restored;
    },
    removeSnapshot: async (_userId, id) => {
      rows.delete(id);
      ops.push(`local:${id}`);
    },
    forget: async (_userId, id) => {
      rows.delete(id);
      ops.push(`forget:${id}`);
    },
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
  it('newDraft: submissionId = draftId (openapi, GAP-142), chưa lưu', async () => {
    const store = memoryStore();
    const uc = createWritingDraftUseCases(store, sequentialIds(), () => new Date('2026-12-10T01:00:00Z'));
    const d = uc.newDraft('u1', PROMPT, 'Travel');
    expect(d.submissionId).toBe(d.draftId);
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

  describe('bỏ nháp (GAP-141)', () => {
    it('xác nhận: xóa nháp trên máy và ghi lệnh xóa vào outbox (đồng bộ sau), giữ nháp khác; nháp giữ vì hết lượt cũng bỏ được', async () => {
      const store = memoryStore();
      const uc = createWritingDraftUseCases(store, sequentialIds(), () => new Date('2026-12-10T01:00:00Z'));
      const a = await uc.saveDraft(uc.newDraft('u1', PROMPT, 'Travel'), 'first');
      const held = await uc.holdForQuota(await uc.saveDraft(uc.newDraft('u1', null, null), 'later'), 'later');
      store.ops.length = 0;
      expect(await uc.discardDraft('u1', a.draftId)).toBe(true);
      expect(await uc.discardDraft('u1', held.draftId)).toBe(true);
      expect(store.ops).toEqual([`delete:${a.draftId}`, `delete:${held.draftId}`]);
      expect(await uc.listDrafts('u1')).toEqual([]);
    });

    it('không bỏ được bản chụp của bài đã nộp hoặc đang chấm: trả false, không xóa, không ghi outbox', async () => {
      const store = memoryStore();
      const uc = createWritingDraftUseCases(store, sequentialIds(), () => new Date('2026-12-10T01:00:00Z'));
      const sent = await uc.markSubmitted(await uc.saveDraft(uc.newDraft('u1', PROMPT, 'Travel'), 'done'), 'done');
      store.ops.length = 0;
      expect(await uc.discardDraft('u1', sent.draftId)).toBe(false);
      expect(store.ops).toEqual([]);
      expect(store.rows.get(sent.draftId)?.status).toBe('submitted');
    });

    it('xóa ở danh sách: một nháp hoặc tất cả, mỗi nháp một lệnh xóa; bỏ qua bản chụp bài đã nộp và trả số đã xóa', async () => {
      const store = memoryStore();
      const uc = createWritingDraftUseCases(store, sequentialIds(), () => new Date('2026-12-10T01:00:00Z'));
      const a = await uc.saveDraft(uc.newDraft('u1', PROMPT, 'Travel'), 'one');
      const b = await uc.saveDraft(uc.newDraft('u1', null, null), 'two');
      const c = await uc.saveDraft(uc.newDraft('u1', PROMPT, 'Travel'), 'three');
      const sent = await uc.markSubmitted(await uc.saveDraft(uc.newDraft('u1', PROMPT, 'Travel'), 'done'), 'done');
      store.ops.length = 0;

      // Nút trên một thẻ.
      expect(await uc.discardDrafts('u1', [b.draftId])).toBe(1);
      expect(store.ops).toEqual([`delete:${b.draftId}`]);
      expect((await uc.listDrafts('u1')).map((d) => d.draftId).sort()).toEqual([a.draftId, c.draftId].sort());

      // "Xóa tất cả": một id lạ lọt vào (bản chụp đã nộp) thì giữ nguyên.
      store.ops.length = 0;
      expect(await uc.discardDrafts('u1', [a.draftId, c.draftId, sent.draftId])).toBe(2);
      expect(store.ops).toEqual([`delete:${a.draftId}`, `delete:${c.draftId}`]);
      expect(await uc.listDrafts('u1')).toEqual([]);
      expect(store.rows.get(sent.draftId)?.status).toBe('submitted');
    });

    it('nháp chờ lượt chấm: hộp xác nhận thêm câu "sẽ không được chấm nữa" (một nháp, hoặc khi "Xóa tất cả" có nháp loại này)', () => {
      expect(discardWarnsQuotaHeld([{ status: 'quotaHeld' }])).toBe(true);
      expect(discardWarnsQuotaHeld([{ status: 'editing' }])).toBe(false);
      expect(discardWarnsQuotaHeld([])).toBe(false);
      expect(discardWarnsQuotaHeld([{ status: 'editing' }, { status: 'quotaHeld' }])).toBe(true);
    });

    it('không lưu (kể cả tự lưu khi app vào nền) nháp đang bỏ hoặc vừa bỏ, bài đã nộp, hoặc ô trống', () => {
      const base = { text: 'some words', submitted: false, discarded: false };
      expect(shouldSaveDraft(base)).toBe(true);
      expect(shouldSaveDraft({ ...base, discarded: true })).toBe(false);
      expect(shouldSaveDraft({ ...base, submitted: true })).toBe(false);
      expect(shouldSaveDraft({ ...base, text: '   ' })).toBe(false);
    });

    it('nút chỉ hiện khi nháp đã lưu, chưa nộp và không đang nộp', () => {
      const base = { saved: true, status: 'editing' as const, submitting: false, submitted: false };
      expect(canDiscardDraft(base)).toBe(true);
      expect(canDiscardDraft({ ...base, status: 'quotaHeld' })).toBe(true);
      // Nháp mới chưa lưu lần nào: chưa có gì để bỏ.
      expect(canDiscardDraft({ ...base, saved: false })).toBe(false);
      expect(canDiscardDraft({ ...base, status: null })).toBe(false);
      // Bài đã nộp, đang chấm hoặc đang gửi: ẩn.
      expect(canDiscardDraft({ ...base, status: 'submitted' })).toBe(false);
      expect(canDiscardDraft({ ...base, submitting: true })).toBe(false);
      expect(canDiscardDraft({ ...base, submitted: true })).toBe(false);
    });
  });

  describe('bài đã nộp và chấm hỏng (GAP-10)', () => {
    const setup = () => {
      const store = memoryStore();
      let clock = new Date('2026-12-10T01:00:00Z');
      const uc = createWritingDraftUseCases(store, sequentialIds(), () => clock);
      const tick = (iso: string) => (clock = new Date(iso));
      return { store, uc, tick };
    };

    it('markSubmitted giữ bản chụp ẩn khỏi danh sách nháp', async () => {
      const { uc } = setup();
      const d = uc.newDraft('u1', PROMPT, 'Travel');
      const snap = await uc.markSubmitted(d, 'My trip was great.');
      expect(snap).toMatchObject({ status: 'submitted', submissionId: d.submissionId, text: 'My trip was great.', wordCount: 4 });
      expect(await uc.listDrafts('u1')).toEqual([]);
    });

    it('failed: tạo lại thành nháp mới (id mới, submissionId = id mới) giữ nội dung, đề, chủ đề, tiêu đề; bản chụp cũ bỏ trên máy', async () => {
      const { uc, store, tick } = setup();
      const d = uc.newDraft('u1', PROMPT, 'Travel');
      await uc.markSubmitted(d, 'My trip was great.');
      tick('2026-12-10T02:00:00Z');
      const restored = await uc.settleSubmitted('u1', d.submissionId, 'failed');
      expect(restored).toMatchObject({
        prompt: PROMPT,
        topic: 'Travel',
        text: 'My trip was great.',
        status: 'editing',
        createdAt: '2026-12-10T02:00:00.000Z',
        updatedAt: '2026-12-10T02:00:00.000Z',
      });
      expect(restored!.draftId).not.toBe(d.draftId);
      expect(restored!.submissionId).toBe(restored!.draftId);
      expect(store.rows.has(d.draftId)).toBe(false);
      expect((await uc.listDrafts('u1')).map((x) => x.draftId)).toEqual([restored!.draftId]);

      // Bài tự do: giữ tiêu đề.
      const free = { ...uc.newDraft('u1', null, null), title: 'My weekend' };
      await uc.markSubmitted(free, 'We went hiking.');
      expect(await uc.settleSubmitted('u1', free.submissionId, 'failed')).toMatchObject({ title: 'My weekend', prompt: null, text: 'We went hiking.' });
      // Gọi lại với id cũ: không còn bản chụp, không tạo thêm.
      expect(await uc.settleSubmitted('u1', d.submissionId, 'failed')).toBeNull();
    });

    it('graded: bỏ bản chụp; pending/retry_queued: giữ nguyên', async () => {
      const { uc, store } = setup();
      const d = uc.newDraft('u1', null, null);
      await uc.markSubmitted(d, 'text');
      expect(await uc.settleSubmitted('u1', d.submissionId, 'pending')).toBeNull();
      expect(await uc.settleSubmitted('u1', d.submissionId, 'retry_queued')).toBeNull();
      expect(store.rows.size).toBe(1);
      expect(await uc.settleSubmitted('u1', d.submissionId, 'graded')).toBeNull();
      expect(store.rows.size).toBe(0);
    });

    it('không đụng nháp đang viết trùng submissionId và nháp của người khác', async () => {
      const { uc, store } = setup();
      const d = await uc.saveDraft(uc.newDraft('u1', null, null), 'still editing');
      expect(await uc.settleSubmitted('u1', d.submissionId, 'graded')).toBeNull();
      expect(await uc.settleSubmitted('u2', d.submissionId, 'failed')).toBeNull();
      expect(store.rows.get(d.draftId)?.status).toBe('editing');
    });

    it('settleSubmittedDrafts đối chiếu theo lịch sử, đếm số nháp tạo lại, bỏ qua lỗi từng bài', async () => {
      const settle = vi.fn(async (_u: string, id: string) => {
        if (id === 'boom') throw new Error('db');
        return id === 'f1' ? ({ draftId: 'x' } as WritingDraft) : null;
      });
      const n = await settleSubmittedDrafts({ settleSubmitted: settle }, 'u1', [
        { submissionId: 'f1', status: 'failed' },
        { submissionId: 'g1', status: 'graded' },
        { submissionId: 'p1', status: 'pending' },
        { submissionId: 'boom', status: 'failed' },
      ]);
      expect(n).toBe(1);
      expect(settle.mock.calls.map((c) => c[1])).toEqual(['f1', 'g1', 'boom']);
    });
  });

  it('đồng bộ đi kèm mỗi lần lưu: sửa và giữ vì hết lượt gửi nội dung; bỏ nháp xóa trên server; nộp (id trùng) bỏ outbox, không gửi gì', async () => {
    const store = memoryStore();
    const uc = createWritingDraftUseCases(store, sequentialIds(), () => new Date('2026-12-10T01:00:00Z'));
    const a = await uc.saveDraft(uc.newDraft('u1', null, null), 'one');
    await uc.holdForQuota(a, 'one two');
    const b = await uc.saveDraft(uc.newDraft('u1', PROMPT, 'Travel'), 'trip');
    await uc.markSubmitted(b, 'trip done');
    await uc.discardDraft('u1', a.draftId);
    // Chấm hỏng: tạo lại nháp thì gửi lại lên server; chấm xong thì chỉ bỏ bản chụp trên máy.
    const restored = await uc.settleSubmitted('u1', b.submissionId, 'failed');
    const c = await uc.saveDraft(uc.newDraft('u1', null, null), 'three');
    await uc.markSubmitted(c, 'three');
    await uc.settleSubmitted('u1', c.submissionId, 'graded');
    expect(store.ops).toEqual([
      `upsert:${a.draftId}`,
      `upsert:${a.draftId}`,
      `upsert:${b.draftId}`,
      `clear:${b.draftId}`,
      `delete:${a.draftId}`,
      `upsert:${restored!.draftId}`,
      `local:${b.draftId}`,
      `upsert:${c.draftId}`,
      `clear:${c.draftId}`,
      `local:${c.draftId}`,
    ]);
  });

  it('nháp tạo trước GAP-142 (submissionId khác draftId): nộp xong vẫn gửi lệnh xóa nháp như trước', async () => {
    const store = memoryStore();
    const uc = createWritingDraftUseCases(store, sequentialIds(), () => new Date('2026-12-10T01:00:00Z'));
    const legacy = { ...uc.newDraft('u1', PROMPT, 'Travel'), submissionId: '5d000000-0000-4000-8000-0000000000aa' };
    await uc.saveDraft(legacy, 'old draft');
    await uc.markSubmitted(legacy, 'old draft');
    expect(store.ops).toEqual([`upsert:${legacy.draftId}`, `delete:${legacy.draftId}`]);
  });
});

describe('nháp bị xóa ở máy khác khi nộp (409 DRAFT_DELETED, API-91)', () => {
  const at = () => new Date('2026-12-26T02:00:00Z');
  const FREEFORM: WritingDraft = {
    draftId: 'd-old',
    userId: 'u1',
    submissionId: 'd-old',
    prompt: null,
    topic: 'travel',
    title: 'My trip',
    text: 'old text',
    wordCount: 2,
    status: 'editing',
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  };

  it('isDraftDeleted: chỉ đúng với lỗi draftDeleted', () => {
    expect(isDraftDeleted({ kind: 'draftDeleted' })).toBe(true);
    expect(isDraftDeleted({ kind: 'conflict' })).toBe(false);
    expect(isDraftDeleted(null)).toBe(false);
  });

  it('nút "Lưu thành bản nháp mới": id mới (submissionId = draftId), giữ đề, chủ đề, tiêu đề, lưu và đồng bộ; nháp cũ không lưu lại', async () => {
    const store = memoryStore();
    const uc = createWritingDraftUseCases(store, sequentialIds(), at);
    store.rows.set(FREEFORM.draftId, FREEFORM);
    await uc.forgetDeletedDraft('u1', FREEFORM.draftId);
    const fresh = await uc.saveAsNewDraft(FREEFORM, 'text typed on this phone');
    expect(fresh).toMatchObject({
      draftId: '00000000-0000-4000-8000-000000000001',
      submissionId: '00000000-0000-4000-8000-000000000001',
      prompt: null,
      topic: 'travel',
      title: 'My trip',
      text: 'text typed on this phone',
      wordCount: 5,
      status: 'editing',
      createdAt: '2026-12-26T02:00:00.000Z',
    });
    expect(store.ops).toEqual(['forget:d-old', `upsert:${fresh.draftId}`]);
    expect((await uc.listDrafts('u1')).map((d) => d.draftId)).toEqual([fresh.draftId]);
  });

  it('nháp theo đề và nháp đang giữ vì hết lượt: nháp mới giữ đề, về trạng thái editing', async () => {
    const store = memoryStore();
    const uc = createWritingDraftUseCases(store, sequentialIds(), at);
    const fresh = await uc.saveAsNewDraft({ ...FREEFORM, prompt: PROMPT, title: null, status: 'quotaHeld' }, 'some text');
    expect(fresh).toMatchObject({ prompt: PROMPT, title: null, status: 'editing' });
    expect(fresh.draftId).not.toBe(FREEFORM.draftId);
  });

  it('nút "Quay về danh sách nháp": nháp cũ đã bỏ trên máy, không gửi lệnh xóa, rời màn không tự lưu', async () => {
    const store = memoryStore();
    const uc = createWritingDraftUseCases(store, sequentialIds(), at);
    store.rows.set(FREEFORM.draftId, FREEFORM);
    await uc.forgetDeletedDraft('u1', FREEFORM.draftId);
    expect(store.ops).toEqual(['forget:d-old']);
    expect(await uc.listDrafts('u1')).toEqual([]);
    expect(shouldSaveDraft({ text: 'text typed on this phone', submitted: false, discarded: false, deleted: true })).toBe(false);
  });
});

describe('leaveDeletedNeedsConfirm (GAP-146)', () => {
  it('nháp đã bị xóa và còn chữ: hỏi trước khi rời màn', () => {
    expect(leaveDeletedNeedsConfirm({ deleted: true, text: 'Some text' })).toBe(true);
  });
  it('chỉ còn khoảng trắng hoặc nháp chưa bị xóa: không hỏi', () => {
    expect(leaveDeletedNeedsConfirm({ deleted: true, text: '  \n ' })).toBe(false);
    expect(leaveDeletedNeedsConfirm({ deleted: false, text: 'Some text' })).toBe(false);
  });
});

describe('createDeletedDraftSaveOnce (GAP-146)', () => {
  const input = { draftId: 'd1', deleted: true, text: 'Some text', abandoned: false };

  it('vào nền nhiều lần: chỉ tạo nháp mới một lần, kể cả khi lần lưu trước chưa xong', async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const save = vi.fn(() => new Promise<boolean>((r) => (finish = r)));
    const once = createDeletedDraftSaveOnce();
    const first = once.auto(input, save);
    const second = once.auto(input, save);
    finish(true);
    expect(await first).toBe(true);
    expect(await second).toBe(false);
    expect(await once.auto(input, save)).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('bấm nút rồi vào nền khi nút chưa lưu xong: không ra hai nháp mới (và ngược lại)', async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const save = vi.fn(() => new Promise<boolean>((r) => (finish = r)));
    const once = createDeletedDraftSaveOnce();
    const byButton = once.manual('d1', save);
    expect(await once.auto(input, save)).toBe(false);
    finish(true);
    expect(await byButton).toBe(true);
    expect(await once.manual('d1', save)).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('không còn chữ, đã bỏ bài hoặc nháp chưa bị xóa: không tự lưu', async () => {
    const save = vi.fn(async () => true);
    const once = createDeletedDraftSaveOnce();
    expect(await once.auto({ ...input, text: '   ' }, save)).toBe(false);
    expect(await once.auto({ ...input, abandoned: true }, save)).toBe(false);
    expect(await once.auto({ ...input, deleted: false }, save)).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it('lưu lỗi: lần sau thử lại được, qua nút hoặc tự lưu', async () => {
    const save = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('disk')).mockResolvedValueOnce(true);
    const once = createDeletedDraftSaveOnce();
    expect(await once.auto(input, save)).toBe(false);
    expect(await once.manual('d1', save)).toBe(false);
    expect(await once.auto(input, save)).toBe(true);
    expect(save).toHaveBeenCalledTimes(3);
  });
});

describe('autoSaveWhenDeleted (409 về khi app ở nền, GAP-146)', () => {
  it('nhận 409 khi app đang ở nền: tự lưu ngay', () => {
    expect(autoSaveWhenDeleted({ deleted: true, appActive: false })).toBe(true);
  });
  it('nhận 409 khi app đang mở, hoặc nháp chưa bị xóa: không tự lưu', () => {
    expect(autoSaveWhenDeleted({ deleted: true, appActive: true })).toBe(false);
    expect(autoSaveWhenDeleted({ deleted: false, appActive: false })).toBe(false);
  });
});
