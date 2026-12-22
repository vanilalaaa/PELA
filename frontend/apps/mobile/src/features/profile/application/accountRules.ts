import { readErrorWait } from '../../../core/application/errorWait';
import type { Profile } from './types';

export type AccountError =
  | { kind: 'wrongPassword' }
  | { kind: 'samePassword' }
  | { kind: 'wrongConfirmation' }
  | { kind: 'emailTaken' }
  | { kind: 'tooMany'; retryAfterSec: number | null; lockedUntil: string | null }
  | { kind: 'offline' }
  | { kind: 'unknown' };

/** Ánh xạ lỗi API-25 sang loại lỗi của màn (màn tự dịch). */
export function mapAccountError(e: unknown, nowMs: number = Date.now()): AccountError {
  const err = e as { status?: number; code?: string } | null;
  if (err?.status === 0) return { kind: 'offline' };
  if (err?.code === 'INVALID_CURRENT_PASSWORD' || err?.code === 'INVALID_CREDENTIALS') return { kind: 'wrongPassword' };
  if (err?.code === 'INVALID_CONFIRMATION' || err?.code === 'INVALID_OTP') return { kind: 'wrongConfirmation' };
  if (err?.code === 'SAME_PASSWORD') return { kind: 'samePassword' };
  if (err?.code === 'EMAIL_TAKEN' || err?.code === 'EMAIL_ALREADY_REGISTERED') return { kind: 'emailTaken' };
  // 423 ACCOUNT_LOCKED: sai mật khẩu quá nhiều lần (SEC-5), chờ rồi thử lại.
  if (err?.status === 429 || err?.status === 423) return { kind: 'tooMany', ...readErrorWait(e, nowMs) };
  return { kind: 'unknown' };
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
