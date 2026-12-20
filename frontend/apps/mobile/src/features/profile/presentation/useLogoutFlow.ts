import { useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSessionActions } from '../../../app/session/useSessionActions';
import { useSession } from '../../../app/session/sessionStore';
import { combineOutboxes, prepareLogout, type LogoutCheck } from '../application/logoutFlow';

/**
 * Luồng đăng xuất (50, BR-13) dùng chung cho Hồ sơ và Cài đặt: đồng bộ outbox (Lesson, Listening, Challenge, báo lỗi) trước khi
 * đăng xuất, còn bản ghi chưa gửi thì cảnh báo mất kết quả. `null` = hộp đóng; `'checking'` = đang đồng bộ và đếm.
 */
export function useLogoutFlow(online: boolean) {
  const { logout } = useSessionActions();
  const { lesson, listening, challenge, settings } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const [state, setState] = useState<LogoutCheck | 'checking' | null>(null);

  const outboxes = (id: string) =>
    combineOutboxes([
      { pendingCount: () => lesson.pendingCount(id), syncPending: () => lesson.syncPending(id) },
      { pendingCount: () => listening.pendingCount(id), syncPending: () => listening.syncPending(id) },
      { pendingCount: () => challenge.pendingCount(id), syncPending: () => challenge.syncPending(id) },
      { pendingCount: () => settings.pendingReportCount(id), syncPending: () => settings.syncPendingReports(id) },
    ]);

  const request = async () => {
    setState('checking');
    setState(userId ? await prepareLogout({ online, ...outboxes(userId) }) : { kind: 'clear' });
  };

  return {
    state,
    /** Mở hộp: đồng bộ outbox trước (có mạng) rồi đếm lại. "Đồng bộ trước" cũng gọi hàm này. */
    request: () => void request(),
    cancel: () => setState(null),
    confirm: () => {
      setState(null);
      void logout();
    },
  };
}

export type LogoutFlow = ReturnType<typeof useLogoutFlow>;
