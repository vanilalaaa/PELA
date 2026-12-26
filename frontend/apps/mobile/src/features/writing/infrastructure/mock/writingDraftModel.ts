import type { Schemas } from '@pela/api-contract';
import { countWords } from '@pela/domain';
import type { FakeServer } from '../../../../core/infrastructure/fakeServer';

type SyncWritingDraft = Schemas['SyncWritingDraft'];
type DraftPayload = Schemas['SyncRecordWritingDraft']['payload'];

/** `writing.max_drafts`, `writing.draft_max_chars` của backend (V1). */
export const MOCK_MAX_DRAFTS = 20;
export const MOCK_DRAFT_MAX_CHARS = 5000;

interface DraftState {
  /** userId → draftId → nháp. */
  drafts: Record<string, Record<string, SyncWritingDraft>>;
  /** Bản thua theo K31 (`sync_conflict`), để test kiểm. */
  conflicts: { userId: string; draftId: string; text: string; title: string | null }[];
}

/** Kết quả `writing_draft_delete`, như `WritingDraftService.DeleteResult` của backend (#69). */
export type DraftDelete = 'deleted' | 'conflict' | 'notFound';

export type DraftWrite =
  | { kind: 'ok'; status: 'accepted' | 'duplicate' | 'conflict'; updatedAt: string }
  | { kind: 'error'; status: number; code: string; details?: unknown };

/**
 * Nháp Writing trên server giả, như `WritingDraftService` + `SyncPushService.draft` của backend: chưa có thì tạo (quá
 * `writing.max_drafts` → 409 `DRAFT_LIMIT_REACHED`); có rồi thì ghi đè; cùng nội dung → `duplicate`; server có bản mới hơn
 * `baseUpdatedAt` (null = chưa thấy) → ghi đè, giữ bản cũ ở `conflicts`, trả `conflict` (K31). Mỗi lần sửa có `updatedAt`
 * tăng ít nhất 1 ms. Xóa chỉ nháp của đúng người.
 */
export function writingDraftModel(server: FakeServer) {
  const state = server.slice<DraftState>('writingDrafts', () => ({ drafts: {}, conflicts: [] }));
  const mine = (userId: string) => state.get().drafts[userId] ?? {};
  const save = (userId: string, draft: SyncWritingDraft) => {
    const s = state.get();
    state.set({ ...s, drafts: { ...s.drafts, [userId]: { ...(s.drafts[userId] ?? {}), [draft.id]: draft } } });
  };
  const nextAt = (prev: string | null) => {
    const now = Math.floor(server.now());
    return new Date(prev ? Math.max(now, Date.parse(prev) + 1) : now).toISOString();
  };

  return {
    list: (userId: string): SyncWritingDraft[] => Object.values(mine(userId)),
    conflicts: () => state.get().conflicts,
    /** Sửa từ máy khác (test và DevUiKit): như một lần lưu mới trên server. */
    editElsewhere(userId: string, draftId: string, text: string) {
      const d = mine(userId)[draftId];
      if (d) save(userId, { ...d, text, wordCount: countWords(text), updatedAt: nextAt(d.updatedAt) });
    },
    upsert(userId: string, p: DraftPayload): DraftWrite {
      const text = p.text ?? '';
      if (text.length > MOCK_DRAFT_MAX_CHARS) return { kind: 'error', status: 422, code: 'VALIDATION_FAILED', details: [{ field: 'text' }] };
      const current = mine(userId)[p.draftId];
      const freeform = (current?.promptSource ?? p.promptSource) === 'freeform';
      if (!current) {
        if (Object.keys(mine(userId)).length >= MOCK_MAX_DRAFTS) return { kind: 'error', status: 409, code: 'DRAFT_LIMIT_REACHED', details: { maxDrafts: MOCK_MAX_DRAFTS } };
        const at = nextAt(null);
        save(userId, {
          id: p.draftId,
          promptSource: p.promptSource,
          promptQuestionId: p.promptQuestionId ?? null,
          ragCacheId: p.ragCacheId ?? null,
          promptText: null,
          title: freeform ? (p.title ? p.title : null) : null,
          text,
          wordCount: countWords(text),
          createdAt: at,
          updatedAt: at,
        });
        return { kind: 'ok', status: 'accepted', updatedAt: at };
      }
      // Tiêu đề: null = giữ; chuỗi rỗng = bỏ; đề có sẵn/AI thì bỏ qua.
      const title = !freeform ? null : p.title === null || p.title === undefined ? (current.title ?? null) : p.title === '' ? null : p.title;
      if (current.text === text && (current.title ?? null) === title) return { kind: 'ok', status: 'duplicate', updatedAt: current.updatedAt };
      const base = p.baseUpdatedAt ? Date.parse(p.baseUpdatedAt) : 0;
      const conflict = Date.parse(current.updatedAt) > base;
      if (conflict) {
        const s = state.get();
        state.set({ ...s, conflicts: [...s.conflicts, { userId, draftId: p.draftId, text: current.text, title: current.title ?? null }] });
      }
      const at = nextAt(current.updatedAt);
      save(userId, { ...current, title, text, wordCount: countWords(text), updatedAt: at });
      return { kind: 'ok', status: conflict ? 'conflict' : 'accepted', updatedAt: at };
    },
    /**
     * Bài nộp bị giữ vì hết lượt (429): như backend, bài là chính dòng nháp cùng id (`grading_status = draft`), tạo mới nếu
     * chưa có (không kiểm `writing.max_drafts`, như `insert` của backend).
     */
    hold(userId: string, d: Pick<SyncWritingDraft, 'id' | 'promptSource' | 'promptQuestionId' | 'ragCacheId' | 'promptText' | 'title' | 'text'>) {
      const current = mine(userId)[d.id];
      const at = nextAt(current?.updatedAt ?? null);
      save(userId, { ...d, wordCount: countWords(d.text), createdAt: current?.createdAt ?? at, updatedAt: at });
    },
    has: (userId: string, draftId: string): boolean => !!mine(userId)[draftId],
    /**
     * `writing_draft_delete` (API-90, như `WritingDraftService.delete`): có `baseUpdatedAt` và bản server mới hơn (so tới mili
     * giây) thì vẫn xóa nhưng giữ bản đó ở `conflicts`, trả `conflict`; không có `baseUpdatedAt` thì xóa không so. Không còn
     * nháp (đã xóa, gửi lại) → `notFound`.
     */
    syncDelete(userId: string, draftId: string, baseUpdatedAt: string | null | undefined): DraftDelete {
      const current = mine(userId)[draftId];
      if (!current) return 'notFound';
      const conflict = !!baseUpdatedAt && Date.parse(current.updatedAt) > Date.parse(baseUpdatedAt);
      const s = state.get();
      const { [draftId]: _gone, ...rest } = mine(userId);
      state.set({
        conflicts: conflict ? [...s.conflicts, { userId, draftId, text: current.text, title: current.title ?? null }] : s.conflicts,
        drafts: { ...s.drafts, [userId]: rest },
      });
      return conflict ? 'conflict' : 'deleted';
    },
    /** true khi đã xóa nháp của đúng người. */
    remove(userId: string, draftId: string): boolean {
      if (!mine(userId)[draftId]) return false;
      const s = state.get();
      const { [draftId]: _gone, ...rest } = mine(userId);
      state.set({ ...s, drafts: { ...s.drafts, [userId]: rest } });
      return true;
    },
  };
}
