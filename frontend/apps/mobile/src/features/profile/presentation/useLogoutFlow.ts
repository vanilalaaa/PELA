import { useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSessionActions } from '../../../app/session/useSessionActions';
import { useSession } from '../../../app/session/sessionStore';
import { learnerOutboxes, prepareLogout, type LogoutCheck } from '../application/logoutFlow';

/**
 * Luồng đăng xuất (50, BR-13) dùng chung cho Hồ sơ và Cài đặt: đồng bộ outbox (Lesson, Listening, Challenge, báo lỗi) trước khi
 * đăng xuất, còn bản ghi chưa gửi thì cảnh báo mất kết quả. `null` = hộp đóng; `'checking'` = đang đồng bộ và đếm.
 */
export function useLogoutFlow(online: boolean) {
  const { logout } = useSessionActions();
  const { lesson, listening, challenge, settings, sync } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const [state, setState] = useState<LogoutCheck | 'checking' | null>(null);
  // "Đăng xuất trên mọi thiết bị" (Auth.Logout.MultiDevice): mặc định tắt, mỗi lần mở hộp chọn lại.
  const [allDevices, setAllDevices] = useState(false);

  const request = async () => {
    if (state === null) setAllDevices(false);
    setState('checking');
    setState(userId ? await prepareLogout({ online, ...learnerOutboxes(userId, { lesson, listening, challenge, settings }, () => sync.worker.request('manual')) }) : { kind: 'clear' });
  };

  return {
    state,
    /** Mở hộp: đồng bộ outbox trước (có mạng) rồi đếm lại. "Đồng bộ trước" cũng gọi hàm này. */
    request: () => void request(),
    cancel: () => setState(null),
    allDevices,
    setAllDevices,
    confirm: () => {
      setState(null);
      void logout(allDevices);
    },
  };
}

export type LogoutFlow = ReturnType<typeof useLogoutFlow>;
