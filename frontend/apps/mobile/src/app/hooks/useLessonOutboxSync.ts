import { useEffect } from 'react';
import { useUseCases } from '../UseCasesContext';
import { useSession } from '../session/sessionStore';
import { useOnlineStatus } from './useOnlineStatus';

/**
 * Gửi lại các bài học đã xong khi offline (outbox, BR-13) mỗi khi mở app hoặc có mạng trở lại. Bản tối thiểu
 * cho Lesson; worker đồng bộ chung làm ở đợt sync (docs/backlog.md).
 */
export function useLessonOutboxSync() {
  const { lesson } = useUseCases();
  const userId = useSession((s) => (s.status === 'signedIn' ? (s.me?.userId ?? null) : null));
  const online = useOnlineStatus();
  useEffect(() => {
    if (!userId || !online) return;
    void lesson.syncPending(userId).catch(() => undefined);
  }, [lesson, userId, online]);
}
