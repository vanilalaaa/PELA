import { readErrorWait } from '../../../core/application/errorWait';
import type { AccountRepository } from './AccountRepository';
import type { Profile } from './types';

export type AccountError =
  | { kind: 'wrongPassword' }
  | { kind: 'samePassword' }
  | { kind: 'wrongConfirmation' }
  | { kind: 'emailTaken' }
  /** 422 SAME_EMAIL: email mới trùng email hiện tại (email trên máy đã cũ, vd. vừa đổi ở thiết bị khác); báo dưới ô. */
  | { kind: 'sameEmail' }
  /** 409 ACCOUNT_NOT_DELETABLE: tài khoản không còn ở trạng thái xóa được (vd. vừa yêu cầu xóa trên thiết bị khác). */
  | { kind: 'notDeletable' }
  /** 401 REAUTH_REQUIRED: `reauthToken` thiếu, hết hạn (5 phút), đã dùng hoặc sai mục đích: phải xác thực lại. */
  | { kind: 'reauthRequired' }
  /** 409 PASSWORD_NOT_SET: tài khoản chỉ đăng nhập Google, chưa có mật khẩu để xác thực lại. */
  | { kind: 'passwordNotSet' }
  /** 422 OTP_EXPIRED: mã hết hạn, đã bị hủy (nhập sai quá số lần) hoặc chưa từng gửi: phải gửi lại mã. */
  | { kind: 'otpExpired' }
  /** 429 OTP_RESEND_TOO_SOON: gửi lại sớm quá, mã cũ vẫn còn hạn; chờ `retryAfterSec` rồi gửi lại. */
  | { kind: 'otpResendTooSoon'; retryAfterSec: number | null }
  | { kind: 'tooMany'; retryAfterSec: number | null; lockedUntil: string | null }
  | { kind: 'offline' }
  | { kind: 'unknown' };

/** Ánh xạ lỗi API-25 sang loại lỗi của màn (màn tự dịch). */
export function mapAccountError(e: unknown, nowMs: number = Date.now()): AccountError {
  const err = e as { status?: number; code?: string } | null;
  if (err?.status === 0) return { kind: 'offline' };
  if (err?.code === 'INVALID_CURRENT_PASSWORD' || err?.code === 'INVALID_CREDENTIALS') return { kind: 'wrongPassword' };
  if (err?.code === 'INVALID_CONFIRMATION' || err?.code === 'INVALID_OTP') return { kind: 'wrongConfirmation' };
  if (err?.code === 'REAUTH_REQUIRED') return { kind: 'reauthRequired' };
  if (err?.code === 'PASSWORD_NOT_SET') return { kind: 'passwordNotSet' };
  if (err?.code === 'OTP_EXPIRED') return { kind: 'otpExpired' };
  if (err?.code === 'OTP_RESEND_TOO_SOON') return { kind: 'otpResendTooSoon', retryAfterSec: readErrorWait(e, nowMs).retryAfterSec };
  if (err?.code === 'SAME_PASSWORD') return { kind: 'samePassword' };
  if (err?.code === 'EMAIL_TAKEN' || err?.code === 'EMAIL_ALREADY_REGISTERED') return { kind: 'emailTaken' };
  if (err?.code === 'SAME_EMAIL') return { kind: 'sameEmail' };
  if (err?.code === 'ACCOUNT_NOT_DELETABLE') return { kind: 'notDeletable' };
  // 423 ACCOUNT_LOCKED: sai mật khẩu quá nhiều lần (SEC-5), chờ rồi thử lại.
  if (err?.status === 429 || err?.status === 423) return { kind: 'tooMany', ...readErrorWait(e, nowMs) };
  return { kind: 'unknown' };
}

/** Khóa i18n của banner lỗi chung ở các màn tài khoản (trừ "quá nhiều lần", có chi tiết riêng); kind lạ dùng câu chung. */
export const accountAlertKey = (kind: AccountError['kind']): string =>
  kind === 'offline'
    ? 'account.alert.offline'
    : kind === 'passwordNotSet'
      ? 'account.alert.passwordNotSet'
      : kind === 'notDeletable'
        ? 'account.alert.notDeletable'
        : 'account.alert.unknown';

/** Kết quả xử lý lỗi khi bấm "Cập nhật mật khẩu" (bước 2 của 44). */
export type PasswordChangeFailure =
  /** Quay về bước 1; mật khẩu mới đã nhập được giữ lại. */
  | { step: 1; field: 'wrongPassword' | 'reauthExpired' }
  | { step: 2; field: 'samePassword' }
  | { step: 2; alert: AccountError };

/** Sai mật khẩu hiện tại hoặc reauthToken hết hạn: về bước 1; mật khẩu mới trùng cũ: ở bước 2; còn lại là banner chung. */
export function passwordChangeFailure(m: AccountError): PasswordChangeFailure {
  if (m.kind === 'wrongPassword') return { step: 1, field: 'wrongPassword' };
  if (m.kind === 'reauthRequired') return { step: 1, field: 'reauthExpired' };
  if (m.kind === 'samePassword') return { step: 2, field: 'samePassword' };
  return { step: 2, alert: m };
}

export type DeletionRow =
  | { key: 'progress' }
  | { key: 'starsStreak'; stars: number; streak: number }
  | { key: 'badges' }
  | { key: 'friends'; count: number };

/** Những gì mất khi xóa tài khoản (46); số liệu lấy từ hồ sơ, không hard-code. */
export function deletionSummary(p: Pick<Profile, 'starTotal' | 'currentStreak' | 'friendCount'>): DeletionRow[] {
  return [
    { key: 'progress' },
    { key: 'starsStreak', stars: p.starTotal, streak: p.currentStreak },
    { key: 'badges' },
    { key: 'friends', count: p.friendCount },
  ];
}

/**
 * Số giây còn lại để hiện. `tickNow` là mốc của lần đếm gần nhất (state) và có thể cũ hơn `realNow` (vừa đặt `availableAt`
 * trong cùng lượt render): lấy mốc mới hơn để không hiện số lớn hơn thời gian chờ thật.
 */
export const countdownSeconds = (availableAt: number | null, tickNow: number, realNow: number): number =>
  availableAt === null ? 0 : resendSecondsLeft(availableAt, Math.max(tickNow, realNow));

/** Khoảng chờ gửi lại OTP khi server không cho biết (`reauth.otp_resend_seconds`, V23). */
export const DEFAULT_OTP_RESEND_SEC = 60;

export type OtpSendOutcome =
  /** Đã gửi mã mới. */
  | { kind: 'sent'; waitSec: number }
  /** 429 OTP_RESEND_TOO_SOON: mã cũ còn hạn, vẫn nhập mã được; chờ `waitSec` mới gửi lại. */
  | { kind: 'tooSoon'; waitSec: number }
  | { kind: 'error'; error: AccountError };

/**
 * Gửi OTP xác thực lại cho xóa tài khoản Google. 429 OTP_RESEND_TOO_SOON không phải lỗi: mã đã gửi trước đó còn hạn,
 * người dùng ở lại ô nhập mã; thời gian chờ lấy từ `details.retryAfterSeconds` (dự phòng Retry-After, rồi 60 giây).
 */
export async function sendDeleteOtp(account: Pick<AccountRepository, 'requestDeleteOtp'>): Promise<OtpSendOutcome> {
  try {
    await account.requestDeleteOtp();
    return { kind: 'sent', waitSec: DEFAULT_OTP_RESEND_SEC };
  } catch (e) {
    const m = mapAccountError(e);
    if (m.kind === 'otpResendTooSoon') return { kind: 'tooSoon', waitSec: m.retryAfterSec ?? DEFAULT_OTP_RESEND_SEC };
    return { kind: 'error', error: m };
  }
}

/** Số giây còn lại đến mốc gửi lại (làm tròn lên, ≥ 0). */
export function resendSecondsLeft(availableAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((availableAtMs - nowMs) / 1000));
}

/** Chữ xác nhận cho tài khoản Google chưa có mật khẩu. */
export const DELETE_CONFIRM_WORD = 'XÓA';

/** Đúng chữ XÓA (bỏ khoảng trắng đầu/cuối, không phân biệt hoa thường; chấp nhận cả gõ không dấu "XOA"). */
export function isDeleteWord(text: string): boolean {
  const t = text.trim().normalize('NFC').toUpperCase();
  return t === DELETE_CONFIRM_WORD || t === 'XOA';
}

/** Nút "Xóa tài khoản vĩnh viễn" chỉ mở khi đã xác nhận: nhập mật khẩu, hoặc gõ XÓA nếu chưa có mật khẩu (BR-33, CO-6). */
export const canDelete = (value: string, hasPassword = true, otpSent = false) =>
  hasPassword || otpSent ? value.length > 0 : isDeleteWord(value);
