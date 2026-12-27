import { useEffect } from 'react';
import { AppState } from 'react-native';
import { SYNC_INTERVAL_MS } from '../../features/sync/application/syncWorker';
import { useUseCases } from '../UseCasesContext';
import { useSession } from '../session/sessionStore';
import { useOnlineStatus } from './useOnlineStatus';

/**
 * Trigger của worker đồng bộ (UC-14): mở app (đăng nhập xong onboarding), có mạng lại, về lại app, mỗi 5 phút khi app
 * đang mở và có mạng. Kéo để làm mới ở Home gọi `sync.worker.request('manual')`.
 */
export function useSyncWorker(): void {
  const { sync } = useUseCases();
  const userId = useSession((s) => (s.status === 'signedIn' && s.onboardingDone ? (s.me?.userId ?? null) : null));
  const online = useOnlineStatus();

  useEffect(() => {
    sync.worker.setUser(userId);
  }, [sync, userId]);

  useEffect(() => {
    if (!userId || !online) return;
    void sync.worker.request('appOpen');
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void sync.worker.request('interval');
    }, SYNC_INTERVAL_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync.worker.request('foreground');
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [sync, userId, online]);
}
