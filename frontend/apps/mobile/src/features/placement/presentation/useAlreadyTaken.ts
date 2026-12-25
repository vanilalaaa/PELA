import { useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSession } from '../../../app/session/sessionStore';
import { onboardingEntry } from '../../onboarding/application/onboardingUseCases';
import type { OnboardingEntry } from '../../onboarding/application/types';

/**
 * Xử lý 409 PLACEMENT_ALREADY_TAKEN (BR-19): hiện thông báo, rồi khi người dùng tiếp tục thì lấy lại
 * tài khoản và trạng thái onboarding từ server và vào đúng nhánh (thường là Main).
 */
export function useAlreadyTaken() {
  const { auth, onboarding } = useUseCases();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Lấy lại tài khoản và trạng thái onboarding từ server, ghi vào phiên; trả bước onboarding (null = đã xong, vào Main). */
  const refresh = async (): Promise<OnboardingEntry> => {
    const [me, status] = await Promise.all([auth.getMe(), onboarding.getStatus()]);
    const entry = onboardingEntry(status);
    useSession.getState().signIn(me, entry);
    return entry;
  };
  return {
    visible,
    show: () => setVisible(true),
    busy,
    refresh,
    continueToApp: async () => {
      setBusy(true);
      try {
        await refresh();
      } catch {
        // Không lấy được trạng thái (mất mạng): server đã ghi nhận bài làm nên vẫn vào app.
        useSession.getState().completeOnboarding();
      } finally {
        setBusy(false);
      }
    },
  };
}
