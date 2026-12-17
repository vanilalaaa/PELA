import { useCallback, useEffect, useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { runVocabAction, toWritingError } from '../application';
import type { VocabAction, WritingError, WritingSubmission, WritingVocabSuggestion } from '../application';

export type ResultState =
  | { kind: 'loading' }
  | { kind: 'ready'; submission: WritingSubmission }
  /** Bài chưa chấm xong (mở từ Lịch sử hoặc deep link): màn chuyển sang Đang chấm. */
  | { kind: 'notGraded' }
  | { kind: 'error'; error: WritingError };

export type VocabToast =
  | 'added'
  | 'autoAdded'
  | 'dismissed'
  | 'conflictAdded'
  | 'conflictDismissed'
  | 'notFound'
  | 'offline'
  | 'failed';

type SuggestionStatus = WritingVocabSuggestion['status'];

/**
 * ViewModel 41 Kết quả chấm (UC-23, Writing.Grade.Output): điểm, tiêu chí, lỗi, câu viết lại, nhận xét, sao (BR-18) và
 * tối đa 3 từ đáng học (BR-30). Điểm và sao lấy nguyên từ server (BR-23).
 */
export function useWritingResultViewModel(submissionId: string) {
  const { writing } = useUseCases();
  const online = useOnlineStatus();
  const [state, setState] = useState<ResultState>({ kind: 'loading' });
  const [statuses, setStatuses] = useState<Record<string, SuggestionStatus>>({});
  const [hidden, setHidden] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: VocabToast; nonce: number } | null>(null);
  const show = (kind: VocabToast) => setToast((t) => ({ kind, nonce: (t?.nonce ?? 0) + 1 }));

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const submission = await writing.getSubmission(submissionId);
      setState(submission.status === 'graded' ? { kind: 'ready', submission } : { kind: 'notGraded' });
    } catch (e) {
      setState({ kind: 'error', error: online ? toWritingError(e) : { kind: 'offline' } });
    }
  }, [writing, submissionId, online]);

  useEffect(() => {
    void load();
    // Tải một lần khi mở màn; Thử lại gọi lại `load`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissionId]);

  const suggestions =
    state.kind === 'ready'
      ? state.submission.vocabSuggestions
          .filter((s) => !hidden.includes(s.suggestionId))
          .map((s) => ({ ...s, status: statuses[s.suggestionId] ?? s.status }))
      : [];

  return {
    state,
    online,
    retry: load,
    suggestions,
    busy,
    toast,
    clearToast: () => setToast(null),
    act: async (action: VocabAction, suggestionId: string) => {
      if (busy) return;
      setBusy(suggestionId);
      try {
        const r = await runVocabAction(writing, action, suggestionId);
        switch (r.kind) {
          case 'done':
            setStatuses((m) => ({ ...m, [suggestionId]: r.status }));
            show(r.status === 'auto_added' ? 'autoAdded' : r.status === 'dismissed' ? 'dismissed' : 'added');
            break;
          case 'conflict':
            setStatuses((m) => ({ ...m, [suggestionId]: r.status }));
            show(r.status === 'added' ? 'conflictAdded' : 'conflictDismissed');
            break;
          case 'notFound':
            setHidden((h) => [...h, suggestionId]);
            show('notFound');
            break;
          default:
            show(r.offline || !online ? 'offline' : 'failed');
        }
      } finally {
        setBusy(null);
      }
    },
  };
}
