import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import type { WritingComposeParams } from '../../../app/navigation/types';
import { autoSaveWhenDeleted, canDiscardDraft, checkWordCount, createDeletedDraftSaveOnce, discardWarnsQuotaHeld, isDraftDeleted, leaveDeletedNeedsConfirm, normalizeTitle, saveWithin, shouldSaveDraft, submitDraft, wordRangeOf } from '../application';
import type { WritingDraft, WritingError, WritingSubmitResult } from '../application';

export type ComposeState =
  | { kind: 'loading' }
  /** Mở nháp theo id mà không còn trên máy. */
  | { kind: 'missing' }
  | { kind: 'editing' }
  /** 41b: hết lượt chấm hôm nay, bài đã giữ dạng nháp. */
  | { kind: 'quota'; dailyLimit: number | null; resetsAt: string | null };

/**
 * ViewModel 40 Soạn bài (UC-10): đếm từ theo quy tắc chung với server, lưu nháp trên máy, nộp bài. Mất mạng thì chặn nộp
 * và giữ nháp; 429 chuyển sang trạng thái 41b; lỗi khác giữ nguyên chữ đã gõ.
 */
export function useWritingComposeViewModel(params: WritingComposeParams) {
  const { writing, writingDrafts } = useUseCases();
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);

  const [state, setState] = useState<ComposeState>({ kind: 'loading' });
  const [draft, setDraft] = useState<WritingDraft | null>(null);
  const [text, setText] = useState('');
  // Tiêu đề bài viết tự do (không bắt buộc, API-56); lưu cùng nháp.
  const [title, setTitle] = useState('');
  const [savedTitle, setSavedTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<WritingError | null>(null);
  const [toast, setToast] = useState<{ kind: 'saved' | 'saveFailed' | 'discarded' | 'discardFailed' | 'savedAsNew'; nonce: number } | null>(null);
  // Nháp đã có trên máy (mở từ danh sách hoặc đã lưu ít nhất một lần): mới hiện nút "Bỏ nháp" (GAP-141).
  const [saved, setSaved] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  // Chữ đã lưu gần nhất, để biết khi rời màn có cần lưu không.
  const [savedText, setSavedText] = useState('');
  // Đã nộp (202): không lưu nháp nữa khi rời màn. Ref để hàm lưu chạy sau khi rời màn vẫn đọc đúng.
  const [submitted, setSubmitted] = useState(false);
  const submittedRef = useRef(false);
  // Nháp đang bỏ hoặc đã bỏ: tự lưu (app vào nền, rời màn) không được ghi lại, kể cả từ closure cũ chưa kịp vẽ lại.
  const discardedIds = useRef(new Set<string>());

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void (async () => {
      if (params.draftId) {
        const found = await writingDrafts.getDraft(userId, params.draftId).catch(() => null);
        if (!alive) return;
        if (!found) return setState({ kind: 'missing' });
        setDraft(found);
        setSaved(true);
        setText(found.text);
        setSavedText(found.text);
        setTitle(found.title ?? '');
        setSavedTitle(found.title ?? '');
      } else {
        setDraft(writingDrafts.newDraft(userId, params.prompt ?? null, params.topic ?? null));
      }
      setState({ kind: 'editing' });
    })();
    return () => {
      alive = false;
    };
    // Tham số route chỉ đọc một lần khi mở màn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const range = wordRangeOf(draft?.prompt ?? null);
  const withTitle = useCallback((d: WritingDraft): WritingDraft => (d.prompt ? d : { ...d, title: normalizeTitle(title) }), [title]);
  const changed = text !== savedText || title !== savedTitle;
  // 409 DRAFT_DELETED (API-91): nháp đã bị xóa ở máy khác; không nộp, không tự lưu cho tới khi lưu thành nháp mới.
  const deleted = isDraftDeleted(error);
  const deletedRef = useRef(false);
  deletedRef.current = deleted;
  const [savingAsNew, setSavingAsNew] = useState(false);
  // Người học đã chọn "Bỏ bài" (GAP-146): app vào nền sau đó không tự lưu thành nháp mới.
  const abandonedRef = useRef(false);
  // Đã tự lưu thành nháp mới lúc app ở nền: báo khi quay lại app.
  const autoSavedNoticeRef = useRef(false);

  /** Lưu chữ đang có thành nháp mới (id mới, giữ đề, chủ đề và tiêu đề). `notify`: toast theo kết quả (nút bấm). */
  const saveDeletedAsNew = async (notify: boolean): Promise<boolean> => {
    if (!draft || !deleted) return false;
    setSavingAsNew(true);
    try {
      const next = await writingDrafts.saveAsNewDraft(withTitle(draft), text);
      setDraft(next);
      setSaved(true);
      setSavedText(text);
      setSavedTitle(title);
      setError(null);
      if (notify) setToast((t) => ({ kind: 'saved', nonce: (t?.nonce ?? 0) + 1 }));
      return true;
    } catch {
      if (notify) setToast((t) => ({ kind: 'saveFailed', nonce: (t?.nonce ?? 0) + 1 }));
      return false;
    } finally {
      setSavingAsNew(false);
    }
  };
  // Chốt chung cho nút và tự lưu: mỗi nháp bị xóa chỉ ra một nháp mới.
  const [saveOnce] = useState(createDeletedDraftSaveOnce);

  /** Tự lưu thành nháp mới (GAP-146); app đang ở nền thì để dành câu báo tới khi quay lại. */
  const autoSaveDeleted = async () => {
    if (!draft) return;
    const ok = await saveOnce.auto({ draftId: draft.draftId, deleted, text, abandoned: abandonedRef.current }, () => saveDeletedAsNew(false));
    if (!ok) return;
    if (AppState.currentState === 'active') setToast((t) => ({ kind: 'savedAsNew', nonce: (t?.nonce ?? 0) + 1 }));
    else autoSavedNoticeRef.current = true;
  };
  // 409 về khi app đã ở nền (bấm Nộp rồi Home ngay): sự kiện vào nền đã qua lúc nháp chưa bị xóa, nên tự lưu ngay khi biết.
  useEffect(() => {
    if (autoSaveWhenDeleted({ deleted, appActive: AppState.currentState === 'active' })) void autoSaveDeleted();
    // Chỉ chạy khi trạng thái "đã bị xóa" vừa đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deleted]);
  const check = checkWordCount(text, range);

  const save = useCallback(
    async (silent: boolean): Promise<boolean> => {
      if (!draft || !shouldSaveDraft({ text, submitted: submittedRef.current, discarded: discardedIds.current.has(draft.draftId), deleted: deletedRef.current }))
        return true;
      try {
        const next = await writingDrafts.saveDraft(withTitle(draft), text);
        setDraft(next);
        setSaved(true);
        setSavedText(text);
        setSavedTitle(title);
        if (!silent) setToast((t) => ({ kind: 'saved', nonce: (t?.nonce ?? 0) + 1 }));
        return true;
      } catch {
        if (!silent) setToast((t) => ({ kind: 'saveFailed', nonce: (t?.nonce ?? 0) + 1 }));
        return false;
      }
    },
    [draft, text, title, withTitle, writingDrafts],
  );

  return {
    state,
    online,
    draft,
    prompt: draft?.prompt ?? null,
    text,
    setText: (next: string) => {
      setText(next);
      if (error?.kind === 'wordCount') setError(null);
    },
    /** Bài viết tự do có ô tiêu đề. */
    freeform: !!draft && !draft.prompt,
    title,
    setTitle,
    range,
    check,
    error,
    submitting,
    canSubmit: online && !submitting && check.status === 'ok' && !!draft && !deleted,
    /** Có chữ chưa lưu: màn tự lưu khi rời hoặc khi app vào nền. Nháp đã bị xóa ở máy khác thì rời màn không lưu gì. */
    dirty: text.trim().length > 0 && changed && !submitted && !deleted,
    /** Nháp đã bị xóa ở máy khác khi nộp (API-91): khung cảnh báo có "Lưu thành bản nháp mới" và "Quay về danh sách nháp". */
    deleted,
    /** Nháp đã bị xóa và còn chữ trên màn: rời màn phải hỏi, vì bài chưa được lưu ở đâu cả (GAP-146). */
    confirmLeaveDeleted: leaveDeletedNeedsConfirm({ deleted, text }),
    savingAsNew,
    /** Lưu chữ đang có thành nháp mới (id mới, giữ đề và tiêu đề); xong thì ở lại màn với nháp mới, nút Nộp mở lại. */
    saveAsNew: async () => {
      if (!draft || !deleted || savingAsNew) return;
      await saveOnce.manual(draft.draftId, () => saveDeletedAsNew(true));
    },
    /** Người học chọn "Bỏ bài" ở hộp hỏi khi rời màn: không tự lưu thành nháp mới nữa. */
    abandonDeleted: () => {
      abandonedRef.current = true;
    },
    /**
     * App vào nền khi nháp đã bị xóa mà còn chữ (GAP-146): tự lưu thành nháp mới, đúng một lần. Quay lại app thì báo
     * "Bài đã được lưu thành bản nháp mới."; lưu xong khi app đã quay lại thì báo ngay.
     */
    autoSaveDeleted,
    /** App quay lại: báo bài đã được tự lưu thành nháp mới (nếu có). */
    onForeground: () => {
      if (!autoSavedNoticeRef.current) return;
      autoSavedNoticeRef.current = false;
      setToast((t) => ({ kind: 'savedAsNew', nonce: (t?.nonce ?? 0) + 1 }));
    },
    saveDraft: () => save(false),
    /** Lưu khi rời màn, chờ tối đa LEAVE_SAVE_TIMEOUT_MS; lỗi hoặc quá hạn thì màn vẫn rời đi. */
    saveBeforeLeave: () => saveWithin(() => save(true)),
    /** Lưu khi app vào nền (không cần chờ). */
    autoSave: () => save(true),
    toast,
    clearToast: () => setToast(null),
    /** Nút "Bỏ nháp": nháp đã lưu, chưa nộp, không đang nộp (GAP-141). */
    canDiscard: !discarding && !deleted && canDiscardDraft({ saved, status: draft?.status ?? null, submitting, submitted }),
    confirmDiscard,
    /** Nháp đang chờ lượt chấm: hộp xác nhận báo bài sẽ không được chấm nữa. */
    discardWarnsHeld: discardWarnsQuotaHeld(draft ? [draft] : []),
    askDiscard: () => setConfirmDiscard(true),
    cancelDiscard: () => setConfirmDiscard(false),
    /**
     * Xác nhận bỏ nháp: xóa trên máy và ghi `writing_draft_delete` vào outbox (offline cũng được). Ở lại màn với ô trống và
     * một nháp mới cùng đề (id mới), để gõ tiếp không ghi đè lên nháp vừa bỏ.
     */
    discard: async () => {
      setConfirmDiscard(false);
      if (!draft || !userId || discarding) return;
      setDiscarding(true);
      discardedIds.current.add(draft.draftId);
      try {
        const done = await writingDrafts.discardDraft(userId, draft.draftId);
        if (!done) {
          discardedIds.current.delete(draft.draftId);
          return;
        }
        setDraft(writingDrafts.newDraft(userId, draft.prompt, draft.topic));
        setSaved(false);
        setText('');
        setSavedText('');
        setTitle('');
        setSavedTitle('');
        setError(null);
        setToast((t) => ({ kind: 'discarded', nonce: (t?.nonce ?? 0) + 1 }));
      } catch {
        discardedIds.current.delete(draft.draftId);
        setToast((t) => ({ kind: 'discardFailed', nonce: (t?.nonce ?? 0) + 1 }));
      } finally {
        setDiscarding(false);
      }
    },
    /** Trả kết quả 202 để màn chuyển sang Đang chấm; các trường hợp khác cập nhật trạng thái màn. */
    submit: async (): Promise<WritingSubmitResult | null> => {
      if (!draft || submitting) return null;
      setSubmitting(true);
      setError(null);
      try {
        const r = await submitDraft(writing, writingDrafts, withTitle(draft), text, online);
        if (r.kind === 'submitted') {
          submittedRef.current = true;
          setSubmitted(true);
          return r.result;
        }
        if (r.kind === 'draftDeleted') {
          // Nháp cũ đã bỏ trên máy: chữ chỉ còn trên màn, không lưu lại vào id cũ.
          discardedIds.current.add(draft.draftId);
          setSaved(false);
          setError(r.error);
          return null;
        }
        // Lưu lỗi thì submitDraft trả lại đúng nháp cũ: chỉ coi là đã lưu khi có bản mới.
        if (r.draft !== draft) setSaved(true);
        setDraft(r.draft);
        setSavedText(r.draft.text);
        setSavedTitle(title);
        if (r.kind === 'quota') setState({ kind: 'quota', dailyLimit: r.dailyLimit, resetsAt: r.resetsAt });
        else setError(r.error);
        return null;
      } finally {
        setSubmitting(false);
      }
    },
  };
}
