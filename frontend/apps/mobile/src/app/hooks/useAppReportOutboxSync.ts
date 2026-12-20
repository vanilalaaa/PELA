import { useEffect } from 'react';
import { useUseCases } from '../UseCasesContext';
import { useSession } from '../session/sessionStore';
import { useOnlineStatus } from './useOnlineStatus';

/** Gửi lại báo lỗi ứng dụng đã xếp hàng khi offline mỗi khi mở app hoặc có mạng trở lại (UC-31 A2, BR-13). */
export function useAppReportOutboxSync() {
  const { settings } = useUseCases();
  const userId = useSession((s) => (s.status === 'signedIn' ? (s.me?.userId ?? null) : null));
  const online = useOnlineStatus();
  useEffect(() => {
    if (!userId || !online) return;
    void settings.syncPendingReports(userId).catch(() => undefined);
  }, [settings, userId, online]);
}
