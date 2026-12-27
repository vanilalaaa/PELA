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
  // "Đăng xuất trên mọi thiết bị" (Auth.Logout.MultiDevice): mặc định tắt, mỗi lần mở hộp chọn lại. Cần mạng: offline thì khóa.
  const [allDevices, setAllDevices] = useState(false);
  // Lần đăng xuất mọi thiết bị vừa rồi lỗi phía server: hộp mở lại kèm lời báo, máy này vẫn đăng nhập.
  const [allDevicesFailed, setAllDevicesFailed] = useState(false);
  // Đang gửi đăng xuất mọi thiết bị: hộp giữ mở với nút đang tải tới khi xong (thành công thì về màn đăng nhập).
  const [busy, setBusy] = useState(false);

  const request = async () => {
    if (state === null) {
      setAllDevices(false);
      setAllDevicesFailed(false);
    }
    setState('checking');
    setState(userId ? await prepareLogout({ online, ...learnerOutboxes(userId, { lesson, listening, challenge, settings }, () => sync.worker.request('manual')) }) : { kind: 'clear' });
  };

  return {
    state,
    /** Mở hộp: đồng bộ outbox trước (có mạng) rồi đếm lại. "Đồng bộ trước" cũng gọi hàm này. */
    request: () => void request(),
    cancel: () => {
      if (!busy) setState(null);
    },
    online,
    allDevices: allDevices && online,
    setAllDevices,
    allDevicesFailed,
    busy,
    confirm: () => {
      if (busy) return;
      const all = allDevices && online;
      setAllDevicesFailed(false);
      if (!all) {
        // Chỉ máy này: không chờ server, đóng hộp và đăng xuất ngay như trước.
        setState(null);
        void logout(false);
        return;
      }
      setBusy(true);
      void logout(true).then(
        (outcome) => {
          setBusy(false);
          if (outcome === 'allDevicesFailed') setAllDevicesFailed(true);
          else setState(null);
        },
        () => setBusy(false),
      );
    },
  };
}

export type LogoutFlow = ReturnType<typeof useLogoutFlow>;
