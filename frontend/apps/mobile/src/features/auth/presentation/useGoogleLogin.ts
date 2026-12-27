import { useState } from 'react';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSessionActions } from '../../../app/session/useSessionActions';
import { mapGoogleLoginError, type GoogleLoginAlert } from './authForms';

/**
 * ViewModel nút Google ở 01 Welcome, 02 Register, 05 Login (UC-01 3.0). `remember` đọc lúc bấm: Login theo ô "Ghi nhớ
 * đăng nhập", hai màn còn lại luôn lưu phiên. Đăng nhập xong RootNavigator tự chuyển nhánh (khảo sát hoặc Trang chủ).
 */
export function useGoogleLogin(remember: () => boolean = () => true) {
  const { auth } = useUseCases();
  const { loginWithGoogle } = useSessionActions();
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<GoogleLoginAlert | null>(null);
  // Bấm hai lần khi hộp chọn tài khoản chưa mở: chỉ một lần đăng nhập.
  const [singleFlight] = useState(createSingleFlight);

  const start = () =>
    singleFlight(async () => {
      setAlert(null);
      setPending(true);
      try {
        await loginWithGoogle(remember());
      } catch (error) {
        setAlert(mapGoogleLoginError(error));
      } finally {
        setPending(false);
      }
    });

  return { available: auth.googleAvailable, pending, alert, start };
}
