import type { Schemas } from '@pela/api-contract';
import type { AuthTokens, PasswordResetTicket } from '../application';

type VerifyOtpResponse = { resetToken: string; expiresIn: number };

/** `TokenResponse` → token phiên (bỏ `expiresIn`, `tokenType`: middleware tự refresh khi gặp 401). */
export const toAuthTokens = (dto: Schemas['TokenResponse']): AuthTokens => ({
  accessToken: dto.accessToken,
  refreshToken: dto.refreshToken,
});

/** Phản hồi `POST /auth/password/verify-otp` → vé đặt lại mật khẩu (`expiresIn` giây → `expiresInSec`). */
export const toPasswordResetTicket = (dto: VerifyOtpResponse): PasswordResetTicket => ({
  resetToken: dto.resetToken,
  expiresInSec: dto.expiresIn,
});
