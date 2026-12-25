import { readErrorWait } from '../../../core/application/errorWait';
import type { AuthUseCases } from './authUseCases';

/**
 * Mốc (ms, đồng hồ máy) được gửi lại mã khôi phục, theo email đã chuẩn hóa. Lưu mốc chứ không lưu số giây, nên đếm đúng khi app
 * vào nền hoặc rời màn rồi quay lại. Chỉ nằm trong bộ nhớ: tắt app thì mất, lần bấm sau server trả 429 với đúng số giây.
 */
export interface ResendCooldownStore {
  get(email: string): number | null;
  set(email: string, availableAtMs: number): void;
}

/** Khóa lưu theo email: bỏ khoảng trắng, không phân biệt hoa thường. */
export const cooldownKey = (email: string): string => email.trim().toLowerCase();

export type ResetCodeOutcome =
  /** 202: luôn như nhau dù email có tài khoản hay không (không lộ tài khoản). */
  | { kind: 'sent' }
  /**
   * 429 OTP_RESEND_TOO_SOON: vừa xin mã (gửi lại sớm quá hoặc quá số lần mỗi giờ). `availableAt` lấy từ
   * `details.retryAfterSeconds`, thiếu thì header Retry-After; thiếu cả hai thì null (không đếm, không khóa nút).
   */
  | { kind: 'tooSoon'; availableAt: number | null }
  | { kind: 'failed'; error: unknown };

/** Bước tiếp theo sau khi xin mã: mở màn nhập mã (kèm câu báo khi vừa xin mã), hoặc báo lỗi tại chỗ. */
export type ResetCodeNext = { kind: 'openOtp'; notice?: 'resendTooSoon' } | { kind: 'failed'; error: unknown };

/**
 * Dùng chung cho 44b và "Quên mật khẩu hiện tại?" ở Cài đặt (GAP-139): 202 mở màn nhập mã; 429 cũng mở, kèm câu báo, vì mã
 * vừa nhận có thể còn hạn và thời gian chờ đã lưu theo email để màn nhập mã đếm ngược; lỗi khác ở lại màn hiện tại.
 */
export function nextAfterResetRequest(outcome: ResetCodeOutcome): ResetCodeNext {
  if (outcome.kind === 'sent') return { kind: 'openOtp' };
  if (outcome.kind === 'tooSoon') return { kind: 'openOtp', notice: 'resendTooSoon' };
  return { kind: 'failed', error: outcome.error };
}

export interface PasswordResetCodes {
  /** Gửi (hoặc gửi lại) mã khôi phục 6 số (Auth.Recover.Request, POST /auth/password/forgot). */
  request(email: string): Promise<ResetCodeOutcome>;
  /** Mốc được gửi lại của email này; null khi không phải chờ. */
  availableAt(email: string): number | null;
}

/**
 * Gửi mã khôi phục và nhớ thời gian chờ gửi lại. Sau 202 không khóa nút: app chưa biết khoảng chờ của server
 * (`auth.password_reset_resend_seconds`, MNT-3) cho tới khi có API-89; bấm sớm thì server trả 429 kèm đúng số giây.
 */
export function createPasswordResetCodes(
  auth: Pick<AuthUseCases, 'requestPasswordReset'>,
  store: ResendCooldownStore,
  now: () => number = Date.now,
): PasswordResetCodes {
  return {
    async request(email) {
      try {
        await auth.requestPasswordReset(email);
        return { kind: 'sent' };
      } catch (error) {
        if ((error as { code?: unknown } | null)?.code !== 'OTP_RESEND_TOO_SOON') return { kind: 'failed', error };
        const at = now();
        const seconds = readErrorWait(error, at).retryAfterSec;
        if (seconds === null) return { kind: 'tooSoon', availableAt: null };
        const availableAt = at + seconds * 1000;
        store.set(cooldownKey(email), availableAt);
        return { kind: 'tooSoon', availableAt };
      }
    },
    availableAt(email) {
      const at = store.get(cooldownKey(email));
      return at !== null && at > now() ? at : null;
    },
  };
}
