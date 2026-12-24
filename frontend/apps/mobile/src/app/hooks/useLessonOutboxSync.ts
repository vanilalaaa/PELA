import { useCallback, useEffect, useState } from 'react';
import { useUseCases } from '../UseCasesContext';

/**
 * Bài học offline bị bỏ vì nộp quá hạn (K36, `OFFLINE_SESSION_EXPIRED` từ sync push): `expiredCount` để màn gốc báo người học.
 * Việc gửi outbox do worker đồng bộ chung làm (`POST /sync/push`, UC-14).
 */
export function useLessonOutboxSync() {
  const { lesson } = useUseCases();
  const [expiredCount, setExpiredCount] = useState(0);
  useEffect(() => lesson.onExpired(() => setExpiredCount((n) => n + 1)), [lesson]);
  const clearExpired = useCallback(() => setExpiredCount(0), []);
  return { expiredCount, clearExpired };
}
