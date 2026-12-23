/**
 * Cổng ra Google Sign-In native (UC-01 3.0, CO-6): lấy ID token để đổi phiên qua `POST /auth/social-login`. App không
 * gọi Supabase hay trình duyệt; backend đổi token qua Supabase Auth (`grant_type=id_token`).
 */
export type GoogleSignInOutcome = { kind: 'success'; idToken: string } | { kind: 'cancelled' };

/**
 * Lỗi phía Google, trước khi gọi server:
 * - `playServices`: thiết bị thiếu hoặc có Google Play Services quá cũ;
 * - `network`: không kết nối được tới Google;
 * - `config`: sai cấu hình (DEVELOPER_ERROR: SHA-1, client ID) hoặc Google không trả ID token;
 * - `inProgress`: đang có một lần đăng nhập Google khác;
 * - `unknown`: lỗi khác.
 */
export type GoogleSignInErrorKind = 'playServices' | 'network' | 'config' | 'inProgress' | 'unknown';

export class GoogleSignInError extends Error {
  readonly kind: GoogleSignInErrorKind;

  constructor(kind: GoogleSignInErrorKind) {
    super(`Google sign-in failed: ${kind}`);
    this.name = 'GoogleSignInError';
    this.kind = kind;
  }
}

export interface GoogleIdentityPort {
  /** Mở hộp chọn tài khoản Google. Người dùng hủy → `cancelled`; lỗi ném `GoogleSignInError`. */
  signIn(): Promise<GoogleSignInOutcome>;
  /** Quên tài khoản đã chọn để lần sau được chọn lại (đăng xuất, xóa tài khoản). */
  signOut(): Promise<void>;
}

export const isGoogleSignInError = (e: unknown): e is GoogleSignInError => e instanceof GoogleSignInError;
