import type { Me } from '../../features/auth/application';
import type { OnboardingEntry, OnboardingStatus } from '../../features/onboarding/application/types';
import { onboardingEntry } from '../../features/onboarding/application/onboardingUseCases';

export interface CompleteSignInDeps {
  /** Đăng nhập (email hoặc Google): lưu token rồi trả `/me`; null = người dùng hủy. Hỏng ở `/me` thì tự xóa token. */
  signIn: () => Promise<Me | null>;
  getOnboardingStatus: () => Promise<OnboardingStatus>;
  /** Xóa token đã lưu (secure-store). */
  clearTokens: () => Promise<void>;
  /** Đăng nhập Google: quên tài khoản vừa chọn khi bước sau hỏng (trừ lỗi mạng), để lần sau chọn lại được. */
  forgetAccount?: (error: unknown) => Promise<void>;
}

/**
 * Chỉ coi là đã đăng nhập khi đủ bước (đăng nhập → `/me` → trạng thái onboarding). Bước sau khi lưu token mà hỏng thì xóa
 * phiên đã lưu rồi ném lỗi cho màn hiện câu lỗi, để không còn phiên dở dang (mở lại app không vào thẳng).
 */
export async function completeSignIn(deps: CompleteSignInDeps): Promise<{ me: Me; onboardingEntry: OnboardingEntry } | null> {
  const me = await deps.signIn();
  if (!me) return null;
  try {
    return { me, onboardingEntry: onboardingEntry(await deps.getOnboardingStatus()) };
  } catch (error) {
    await deps.clearTokens().catch(() => undefined);
    await deps.forgetAccount?.(error).catch(() => undefined);
    throw error;
  }
}
