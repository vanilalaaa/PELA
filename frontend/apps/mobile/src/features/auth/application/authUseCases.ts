import type { AuthRepository, SessionTokenPort } from './AuthRepository';
import { GoogleSignInError, type GoogleIdentityPort } from './GoogleIdentityPort';
import type { LoginInput, Me, RegisterInput, ResetPasswordInput } from './types';

export interface AuthUseCases {
  register(input: RegisterInput): ReturnType<AuthRepository['register']>;
  /**
   * Đăng nhập rồi lưu token; trả thông tin tài khoản. `remember` (mặc định true): có lưu phiên bền
   * trên thiết bị không (Auth.Login.Remember).
   */
  login(input: LoginInput, options?: { remember?: boolean }): Promise<Me>;
  /** Có Google Sign-In để dùng không (chế độ API cần Web Client ID; thiếu thì nút Google tắt). */
  readonly googleAvailable: boolean;
  /**
   * Đăng nhập Google (UC-01 3.0): lấy ID token, đổi phiên qua server, lưu token như `login`; trả `/me`. Người dùng hủy
   * → null, không lưu gì. Lỗi Google ném `GoogleSignInError`, lỗi server ném ApiRequestError.
   */
  loginWithGoogle(options?: { remember?: boolean }): Promise<Me | null>;
  /** Quên tài khoản Google đã chọn (best-effort, không ném lỗi). */
  signOutGoogle(): Promise<void>;
  /** Như `signOutGoogle` nhưng giữ tài khoản khi lỗi là lỗi mạng (status 0): dùng khi đăng nhập hỏng ở bước sau Google. */
  forgetGoogleAfterFailure(error: unknown): Promise<void>;
  /**
   * Gọi /auth/logout rồi xoá token. Chỉ máy này (mặc định): LUÔN xoá token, kể cả khi server lỗi hoặc mất mạng; lỗi server
   * bị bỏ qua (best-effort), người dùng vẫn đăng xuất trên thiết bị. `allDevices` (Auth.Logout.MultiDevice): server lỗi thì
   * ném lỗi và GIỮ token, vì các máy khác chưa bị đăng xuất; người dùng cần biết để thử lại.
   */
  logout(allDevices?: boolean): Promise<void>;
  /** Khởi động app: có token thì lấy /me; không có thì null. Lỗi ném ra để caller về màn đăng nhập. */
  restoreSession(): Promise<Me | null>;
  getMe(): Promise<Me>;
  requestPasswordReset(email: string): Promise<void>;
  verifyPasswordOtp: AuthRepository['verifyPasswordOtp'];
  resetPassword(input: ResetPasswordInput): Promise<void>;
}

export function createAuthUseCases(repo: AuthRepository, tokens: SessionTokenPort, google: GoogleIdentityPort | null = null): AuthUseCases {
  /** Token vừa lưu mà /me hỏng: xóa token, để không còn phiên dở dang (màn vẫn ở Đăng nhập, mở lại app không vào thẳng). */
  const meOrDiscard = async () => {
    try {
      return await repo.getMe();
    } catch (error) {
      await tokens.clear().catch(() => undefined);
      throw error;
    }
  };
  /**
   * Google đã chọn tài khoản nhưng bước sau bị từ chối (đình chỉ, token sai, /me lỗi…): quên tài khoản đó để lần sau hộp chọn hiện
   * lại và người dùng đổi được tài khoản. Lỗi mạng (status 0) thì giữ, để thử lại không phải chọn lại.
   */
  const forgetGoogleUnlessOffline = async (error: unknown) => {
    if ((error as { status?: unknown } | null)?.status === 0) return;
    await google?.signOut().catch(() => undefined);
  };
  return {
    register: (input) => repo.register(input),
    async login(input, options) {
      const session = await repo.login(input);
      await tokens.set(session, { persist: options?.remember ?? true });
      return meOrDiscard();
    },
    googleAvailable: google !== null,
    async loginWithGoogle(options) {
      if (!google) throw new GoogleSignInError('config');
      const outcome = await google.signIn();
      if (outcome.kind === 'cancelled') return null;
      try {
        const session = await repo.socialLogin({ provider: 'google', idToken: outcome.idToken });
        await tokens.set(session, { persist: options?.remember ?? true });
        return await meOrDiscard();
      } catch (error) {
        await forgetGoogleUnlessOffline(error);
        throw error;
      }
    },
    async signOutGoogle() {
      await google?.signOut().catch(() => undefined);
    },
    forgetGoogleAfterFailure: (error) => forgetGoogleUnlessOffline(error),
    async logout(allDevices = false) {
      if (allDevices) {
        await repo.logout(true);
        await tokens.clear();
        return;
      }
      try {
        await repo.logout(allDevices);
      } catch {
        // Best-effort: phiên phía server sẽ tự hết hạn; không chặn đăng xuất cục bộ.
      } finally {
        await tokens.clear();
      }
    },
    async restoreSession() {
      const current = await tokens.get();
      if (!current) return null;
      return repo.getMe();
    },
    getMe: () => repo.getMe(),
    requestPasswordReset: (email) => repo.requestPasswordReset(email),
    verifyPasswordOtp: (email, code) => repo.verifyPasswordOtp(email, code),
    resetPassword: (input) => repo.resetPassword(input),
  };
}
