import { useEffect } from 'react';
import { useUseCases } from '../UseCasesContext';
import { useSession } from '../session/sessionStore';
import { useOnlineStatus } from './useOnlineStatus';

/** Gửi lại bài Thử thách đã làm khi offline mỗi khi mở app hoặc có mạng trở lại (BR-13, BR-23). */
export function useChallengeOutboxSync() {
  const { challenge } = useUseCases();
  const userId = useSession((s) => (s.status === 'signedIn' ? (s.me?.userId ?? null) : null));
  const online = useOnlineStatus();
  useEffect(() => {
    if (!userId || !online) return;
    void challenge.syncPending(userId).catch(() => undefined);
  }, [challenge, userId, online]);
}
