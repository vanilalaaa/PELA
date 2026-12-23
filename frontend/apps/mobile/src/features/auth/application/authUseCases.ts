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
  /**
   * Gọi /auth/logout rồi LUÔN xoá token, kể cả khi server lỗi hoặc mất mạng. Lỗi server bị bỏ qua
   * (best-effort): người dùng vẫn đăng xuất trên thiết bị, không ném ra cho nút đăng xuất.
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
      const session = await repo.socialLogin({ provider: 'google', idToken: outcome.idToken });
      await tokens.set(session, { persist: options?.remember ?? true });
      return meOrDiscard();
    },
    async signOutGoogle() {
      await google?.signOut().catch(() => undefined);
    },
    async logout(allDevices = false) {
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
