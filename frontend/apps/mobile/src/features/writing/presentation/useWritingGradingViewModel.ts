import { useCallback, useEffect, useRef, useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { gradingStage, toWritingError } from '../application';
import type { GradingStage, WritingError } from '../application';

/** Hỏi lại server mỗi 2 giây, tối đa 60 giây cho một lượt chờ trên màn (người học có thể rời màn bất cứ lúc nào). */
const POLL = { intervalMs: 2_000, timeoutMs: 60_000 };
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type GradingState = { kind: 'loading' } | GradingStage | { kind: 'error'; error: WritingError };

/**
 * ViewModel 40b Đang chấm (UC-10 bước 4, UC-23): hỏi trạng thái tới khi chấm xong, hẹn chấm lại (GAP-10), hỏng, hoặc
 * hết thời gian chờ của màn. Chấm xong thì màn chuyển sang Kết quả. Chấm hỏng thì tạo lại nháp trên máy từ bản chụp lúc
 * nộp (GAP-10); `draftRestored` cho màn biết có nói "bài đã lưu nháp" được không.
 */
export function useWritingGradingViewModel(submissionId: string) {
  const { writing, writingDrafts } = useUseCases();
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);
  const [state, setState] = useState<GradingState>({ kind: 'loading' });
  const [draftRestored, setDraftRestored] = useState(false);
  const run = useRef(0);

  const poll = useCallback(async () => {
    const id = ++run.current;
    const cancelled = () => run.current !== id;
    let waited = 0;
    try {
      const sub = await writing.waitForGrading(submissionId, {
        ...POLL,
        sleep: async (ms) => {
          await sleep(ms);
          waited += ms;
        },
        isCancelled: cancelled,
        onUpdate: (s) => {
          if (!cancelled() && s.status === 'pending') setState({ kind: 'pending' });
        },
      });
      if (userId && (sub.status === 'failed' || sub.status === 'graded')) {
        const restored = await writingDrafts.settleSubmitted(userId, submissionId, sub.status).catch(() => null);
        if (restored && !cancelled()) setDraftRestored(true);
      }
      if (!cancelled()) setState(gradingStage(sub, waited >= POLL.timeoutMs));
    } catch (e) {
      if (!cancelled()) setState({ kind: 'error', error: online ? toWritingError(e) : { kind: 'offline' } });
    }
  }, [writing, writingDrafts, userId, submissionId, online]);

  useEffect(() => {
    void poll();
    return () => {
      // Rời màn: dừng hỏi.
      run.current += 1;
    };
  }, [poll]);

  return {
    state,
    /** Bài chấm hỏng đã được tạo lại thành nháp trên máy. */
    draftRestored,
    online,
    retry: () => {
      setState({ kind: 'loading' });
      void poll();
    },
  };
}
