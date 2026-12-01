import type { Profile } from './types';

export type AccountError =
  | { kind: 'wrongPassword' }
  | { kind: 'samePassword' }
  | { kind: 'emailTaken' }
  | { kind: 'tooMany'; retryAfterSec: number | null }
  | { kind: 'offline' }
  | { kind: 'unknown' };

/** Ánh xạ lỗi API-25 sang loại lỗi của màn (màn tự dịch). */
export function mapAccountError(e: unknown): AccountError {
  const err = e as { status?: number; code?: string; retryAfterSec?: number | null } | null;
  if (err?.status === 0) return { kind: 'offline' };
  if (err?.code === 'INVALID_CURRENT_PASSWORD' || err?.code === 'INVALID_CREDENTIALS') return { kind: 'wrongPassword' };
  if (err?.code === 'SAME_PASSWORD') return { kind: 'samePassword' };
  if (err?.code === 'EMAIL_TAKEN') return { kind: 'emailTaken' };
  if (err?.status === 429) return { kind: 'tooMany', retryAfterSec: err.retryAfterSec ?? null };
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

/** Nút "Xóa tài khoản vĩnh viễn" chỉ mở khi đã nhập mật khẩu (BR-33). */
export const canDelete = (password: string) => password.length > 0;
