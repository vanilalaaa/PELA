import { useCallback, useEffect, useRef, useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { gradingStage, toWritingError } from '../application';
import type { GradingStage, WritingError } from '../application';

/** Hỏi lại server mỗi 2 giây, tối đa 60 giây cho một lượt chờ trên màn (người học có thể rời màn bất cứ lúc nào). */
const POLL = { intervalMs: 2_000, timeoutMs: 60_000 };
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type GradingState = { kind: 'loading' } | GradingStage | { kind: 'error'; error: WritingError };

/**
 * ViewModel 40b Đang chấm (UC-10 bước 4, UC-23): hỏi trạng thái tới khi chấm xong, hẹn chấm lại (GAP-10), hỏng, hoặc
 * hết thời gian chờ của màn. Chấm xong thì màn chuyển sang Kết quả.
 */
export function useWritingGradingViewModel(submissionId: string) {
  const { writing } = useUseCases();
  const online = useOnlineStatus();
  const [state, setState] = useState<GradingState>({ kind: 'loading' });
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
      if (!cancelled()) setState(gradingStage(sub, waited >= POLL.timeoutMs));
    } catch (e) {
      if (!cancelled()) setState({ kind: 'error', error: online ? toWritingError(e) : { kind: 'offline' } });
    }
  }, [writing, submissionId, online]);

  useEffect(() => {
    void poll();
    return () => {
      // Rời màn: dừng hỏi.
      run.current += 1;
    };
  }, [poll]);

  return {
    state,
    online,
    retry: () => {
      setState({ kind: 'loading' });
      void poll();
    },
  };
}
