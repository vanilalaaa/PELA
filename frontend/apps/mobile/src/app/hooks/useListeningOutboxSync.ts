import { useEffect } from 'react';
import { useUseCases } from '../UseCasesContext';
import { useSession } from '../session/sessionStore';
import { useOnlineStatus } from './useOnlineStatus';

/**
 * Gửi lại các bài nghe đã xong khi offline (outbox, kind listening_answers, BR-13) mỗi khi mở app hoặc có mạng trở lại.
 * Gửi lại cùng `sessionId` là an toàn (idempotent); màn kết quả đang mở nhận kết quả qua `listening.onSynced`.
 */
export function useListeningOutboxSync() {
  const { listening } = useUseCases();
  const userId = useSession((s) => (s.status === 'signedIn' ? (s.me?.userId ?? null) : null));
  const online = useOnlineStatus();
  useEffect(() => {
    if (!userId || !online) return;
    void listening.syncPending(userId).catch(() => undefined);
  }, [listening, userId, online]);
}
