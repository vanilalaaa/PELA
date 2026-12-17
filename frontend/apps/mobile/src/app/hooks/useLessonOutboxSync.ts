import { useCallback, useEffect, useState } from 'react';
import { useUseCases } from '../UseCasesContext';
import { useSession } from '../session/sessionStore';
import { useOnlineStatus } from './useOnlineStatus';

/**
 * Gửi lại các bài học đã xong khi offline (outbox, BR-13) mỗi khi mở app hoặc có mạng trở lại. Bản tối thiểu
 * cho Lesson; worker đồng bộ chung làm ở đợt sync (docs/backlog.md). `expiredCount`: số bài vừa bị bỏ vì nộp quá hạn
 * (K36), để màn gốc báo người học.
 */
export function useLessonOutboxSync() {
  const { lesson } = useUseCases();
  const userId = useSession((s) => (s.status === 'signedIn' ? (s.me?.userId ?? null) : null));
  const online = useOnlineStatus();
  const [expiredCount, setExpiredCount] = useState(0);
  // Đăng ký trước khi gửi để không lỡ thông báo.
  useEffect(() => lesson.onExpired(() => setExpiredCount((n) => n + 1)), [lesson]);
  useEffect(() => {
    if (!userId || !online) return;
    void lesson.syncPending(userId).catch(() => undefined);
  }, [lesson, userId, online]);
  const clearExpired = useCallback(() => setExpiredCount(0), []);
  return { expiredCount, clearExpired };
}
