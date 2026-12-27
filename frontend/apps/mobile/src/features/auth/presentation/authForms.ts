/**
 * Luật form và ánh xạ lỗi cho màn Auth (UC-01, Auth.Register.Validate, BR-1). Hàm thuần, có test.
 * Thông điệp là key i18n dưới `auth.validation` / `auth.error`; màn tự dịch.
 * Mã lỗi theo docs/api/openapi.yaml (không tự đặt mã mới).
 */
import { z } from 'zod';
import { formatMinSec } from '../../../core/application/countdown';
import { readErrorWait } from '../../../core/application/errorWait';
import { evaluatePassword } from '@pela/domain';
import { isGoogleSignInError } from '../application';

// Giới hạn theo OpenAPI RegisterRequest (fullName ≤ 100, email ≤ 150, password ≤ 72).
export const FULL_NAME_MAX = 100;
export const EMAIL_MAX = 150;
export const PASSWORD_MAX = 72;

const email = z
  .string()
  .trim()
  .min(1, 'required')
  .max(EMAIL_MAX, 'emailTooLong')
  .pipe(z.email('invalidEmail'));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'required'),
});
export type LoginForm = z.infer<typeof loginSchema>;

/** Luật mật khẩu mới dùng chung (đăng ký, đặt lại, đổi mật khẩu trong Hồ sơ). */
export const newPasswordRule = z
  .string()
  .min(1, 'required')
  .max(PASSWORD_MAX, 'passwordTooLong')
  .refine((p) => evaluatePassword(p).valid, 'weakPassword');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(1, 'required').max(FULL_NAME_MAX, 'nameTooLong'),
    email,
    password: newPasswordRule,
    confirmPassword: z.string().min(1, 'required'),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'passwordMismatch' });
export type RegisterForm = z.infer<typeof registerSchema>;

/** 44b: email nhận mã (POST /auth/password/forgot). */
export const forgotSchema = z.object({ email });
export type ForgotForm = z.infer<typeof forgotSchema>;

/** 44d: mật khẩu mới theo luật như đăng ký (Auth.Recover.Reset, GAP-17). */
export const resetSchema = z
  .object({ password: newPasswordRule, confirmPassword: z.string().min(1, 'required') })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'passwordMismatch' });
export type ResetForm = z.infer<typeof resetSchema>;

/** Lỗi API dạng tối thiểu (presentation không import infrastructure). */
interface ApiErrorLike {
  status?: number;
  code?: string;
  details?: unknown;
  /** Header Retry-After (giây), có khi 429. */
  retryAfterSec?: number | null;
}

function asApiError(error: unknown): ApiErrorLike {
  return typeof error === 'object' && error !== null ? (error as ApiErrorLike) : {};
}

function detail(error: ApiErrorLike, key: string): string | null {
  const d = error.details;
  if (typeof d !== 'object' || d === null || Array.isArray(d)) return null;
  const v = (d as Record<string, unknown>)[key];
  return typeof v === 'string' ? v : null;
}

export type FieldErrors = Partial<Record<string, string>>;

/** VALIDATION_FAILED: details là danh sách {field, message} → lỗi chung "invalidValue" dưới từng ô. */
function validationFieldErrors(error: ApiErrorLike): FieldErrors {
  if (!Array.isArray(error.details)) return {};
  const out: FieldErrors = {};
  for (const item of error.details) {
    const field = (item as { field?: unknown } | null)?.field;
    if (typeof field === 'string') out[field] = 'invalidValue';
  }
  return out;
}

/** Lỗi chung cho mọi form auth (mạng, quá tải, dịch vụ xác thực, không rõ). */
export type CommonAlert =
  | { key: 'network' }
  | { key: 'tooManyRequests'; retryAfterSec: number | null }
  | { key: 'providerUnavailable' }
  | { key: 'unknown' };

function commonAlert(error: ApiErrorLike): CommonAlert {
  if (error.status === 0) return { key: 'network' };
  if (error.status === 429 || error.code === 'TOO_MANY_REQUESTS') {
    return { key: 'tooManyRequests', retryAfterSec: readErrorWait(error).retryAfterSec };
  }
  if (error.status === 503 || error.code === 'AUTH_PROVIDER_UNAVAILABLE') return { key: 'providerUnavailable' };
  return { key: 'unknown' };
}

type BlockedAlert =
  | { key: 'suspended'; reason: string | null; suspendedUntil: string | null }
  | { key: 'pendingDeletion'; deletionScheduledAt: string | null };

/** Tài khoản bị đình chỉ hoặc chờ xóa (OpenAPI AccountBlocked), dùng chung cho đăng nhập email và Google. */
function blockedAlert(e: ApiErrorLike): BlockedAlert | null {
  if (e.code === 'ACCOUNT_SUSPENDED') return { key: 'suspended', reason: detail(e, 'reason'), suspendedUntil: detail(e, 'suspendedUntil') };
  if (e.code === 'ACCOUNT_PENDING_DELETION') return { key: 'pendingDeletion', deletionScheduledAt: detail(e, 'deletionScheduledAt') };
  return null;
}

export type LoginAlert =
  | { key: 'invalidCredentials' }
  | { key: 'locked'; lockedUntil: string | null }
  | { key: 'unverified' }
  | { key: 'suspended'; reason: string | null; suspendedUntil: string | null }
  | { key: 'pendingDeletion'; deletionScheduledAt: string | null }
  | { key: 'invalidInput' }
  | CommonAlert;

/** UC-01 2.0.E1–E4, Auth.Login.Suspended/PendingDeletion (POST /auth/login). */
export function mapLoginError(raw: unknown): { alert: LoginAlert; fieldErrors: FieldErrors } {
  const e = asApiError(raw);
  switch (e.code) {
    case 'INVALID_CREDENTIALS':
      return { alert: { key: 'invalidCredentials' }, fieldErrors: { email: 'highlight', password: 'highlight' } };
    case 'ACCOUNT_LOCKED':
      return { alert: { key: 'locked', lockedUntil: detail(e, 'lockedUntil') }, fieldErrors: {} };
    case 'EMAIL_NOT_VERIFIED':
      return { alert: { key: 'unverified' }, fieldErrors: {} };
    case 'ACCOUNT_SUSPENDED':
    case 'ACCOUNT_PENDING_DELETION':
      return { alert: blockedAlert(e)!, fieldErrors: {} };
    case 'VALIDATION_FAILED':
      return { alert: { key: 'invalidInput' }, fieldErrors: validationFieldErrors(e) };
    default:
      return { alert: commonAlert(e), fieldErrors: {} };
  }
}

export type GoogleLoginAlert = { key: 'googlePlayServices' } | { key: 'googleRejected' } | { key: 'googleConfig' } | BlockedAlert | CommonAlert;

/**
 * Đăng nhập Google (UC-01 3.0, POST /auth/social-login): lỗi phía Google trước, rồi mã lỗi server theo OpenAPI. null =
 * không báo gì (đang có một lần đăng nhập Google khác; người dùng hủy không ném lỗi).
 */
export function mapGoogleLoginError(raw: unknown): GoogleLoginAlert | null {
  if (isGoogleSignInError(raw)) {
    switch (raw.kind) {
      case 'inProgress':
        return null;
      case 'playServices':
        return { key: 'googlePlayServices' };
      case 'network':
        return { key: 'network' };
      case 'config':
        return { key: 'googleConfig' };
      default:
        return { key: 'unknown' };
    }
  }
  const e = asApiError(raw);
  if (e.code === 'INVALID_SOCIAL_TOKEN') return { key: 'googleRejected' };
  return blockedAlert(e) ?? commonAlert(e);
}

export type RegisterAlert = { key: 'emailTaken' } | { key: 'invalidInput' } | CommonAlert;

/** UC-01 1.0.E1 (BR-1), POST /auth/register. */
export function mapRegisterError(raw: unknown): { alert: RegisterAlert; fieldErrors: FieldErrors } {
  const e = asApiError(raw);
  if (e.code === 'EMAIL_ALREADY_REGISTERED') return { alert: { key: 'emailTaken' }, fieldErrors: { email: 'emailTakenHint' } };
  if (e.code === 'VALIDATION_FAILED') return { alert: { key: 'invalidInput' }, fieldErrors: validationFieldErrors(e) };
  return { alert: commonAlert(e), fieldErrors: {} };
}

export type ForgotAlert =
  | { key: 'invalidInput' }
  /** 429 OTP_RESEND_TOO_SOON: vừa xin mã; không khẳng định mã cũ còn hạn (có thể do quá số lần mỗi giờ). Thời gian chờ hiện ở nút. */
  | { key: 'resendTooSoon' }
  /** 503 (hàng đợi gửi mã đầy, dịch vụ xác thực lỗi): báo bận, không khóa nút theo đồng hồ. */
  | { key: 'serviceBusy' }
  | CommonAlert;

/**
 * 44b / "Gửi lại mã" ở 44c (POST /auth/password/forgot). API luôn trả 202 với email hợp lệ dạng,
 * nên không có lỗi "email không tồn tại" (không tiết lộ tài khoản).
 */
export function mapForgotError(raw: unknown): { alert: ForgotAlert; fieldErrors: FieldErrors } {
  const e = asApiError(raw);
  if (e.code === 'VALIDATION_FAILED') return { alert: { key: 'invalidInput' }, fieldErrors: validationFieldErrors(e) };
  if (e.code === 'OTP_RESEND_TOO_SOON') return { alert: { key: 'resendTooSoon' }, fieldErrors: {} };
  if (e.status === 503 || e.code === 'AUTH_PROVIDER_UNAVAILABLE') return { alert: { key: 'serviceBusy' }, fieldErrors: {} };
  return { alert: commonAlert(e), fieldErrors: {} };
}

export type OtpAlert = { key: 'invalidOtp' } | CommonAlert;

/** 44c (POST /auth/password/verify-otp): INVALID_OTP = mã sai hoặc đã hết hạn (OpenAPI gộp một mã). */
export function mapOtpError(raw: unknown): OtpAlert {
  const e = asApiError(raw);
  if (e.code === 'INVALID_OTP' || e.code === 'VALIDATION_FAILED') return { key: 'invalidOtp' };
  return commonAlert(e);
}

export type ResetAlert = { key: 'resetExpired' } | { key: 'invalidInput' } | CommonAlert;

/** 44d (POST /auth/password/reset): token hỏng/hết hạn → banner hết hạn; mật khẩu bị từ chối → lỗi dưới ô. */
export function mapResetError(raw: unknown): { alert: ResetAlert | null; fieldErrors: FieldErrors } {
  const e = asApiError(raw);
  switch (e.code) {
    case 'INVALID_RESET_TOKEN':
      return { alert: { key: 'resetExpired' }, fieldErrors: {} };
    case 'WEAK_PASSWORD':
      return { alert: null, fieldErrors: { password: 'weakPassword' } };
    case 'SAME_PASSWORD':
      return { alert: null, fieldErrors: { password: 'samePassword' } };
    case 'VALIDATION_FAILED': {
      const fields = validationFieldErrors(e);
      // Server đặt tên ô theo body: newPassword/confirmPassword.
      const out: FieldErrors = {};
      if (fields.newPassword || fields.password) out.password = 'invalidValue';
      if (fields.confirmPassword) out.confirmPassword = 'invalidValue';
      return { alert: { key: 'invalidInput' }, fieldErrors: out };
    }
    default:
      return { alert: commonAlert(e), fieldErrors: {} };
  }
}

/** Mốc hết hạn phiên đặt lại (ISO) từ `expiresIn` server trả lúc xác thực mã. */
export function resetDeadline(nowMs: number, expiresInSec: number): string {
  return new Date(nowMs + Math.max(0, expiresInSec) * 1000).toISOString();
}

/** Đã quá hạn đặt lại chưa; mốc sai định dạng coi như hết hạn. */
export function isResetExpired(deadlineIso: string, nowMs: number): boolean {
  const at = Date.parse(deadlineIso);
  return Number.isNaN(at) || nowMs >= at;
}

/** Nút "Gửi lại mã" ở 44c: khóa khi đang gửi hoặc đang đếm; nhãn hiện thời gian còn lại dạng phút:giây. */
export type ResendButton = { disabled: boolean; label: 'resend' | 'resending' | 'wait' };

export function resendButton(secondsLeft: number, resending: boolean): ResendButton {
  if (resending) return { disabled: true, label: 'resending' };
  if (secondsLeft > 0) return { disabled: true, label: 'wait' };
  return { disabled: false, label: 'resend' };
}

/** Khóa i18n của nhãn "Gửi lại mã" theo trạng thái nút; `wait` kèm thời gian còn lại dạng phút:giây. */
export function resendLinkText(button: ResendButton, secondsLeft: number): { key: string; time?: string } {
  if (button.label === 'resending') return { key: 'auth.otp.resending' };
  if (button.label === 'wait') return { key: 'auth.otp.resendIn', time: formatMinSec(secondsLeft) };
  return { key: 'auth.otp.resend' };
}
