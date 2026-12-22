import { describe, expect, it } from 'vitest';
import { canDelete, isDeleteWord, deletionSummary, mapAccountError, resendSecondsLeft } from './accountRules';

const e = (status: number, code = '', retryAfterSec: number | null = null) => ({ status, code, retryAfterSec });

describe('mapAccountError (API-25)', () => {
  it('ánh xạ theo mã', () => {
    expect(mapAccountError(e(0))).toEqual({ kind: 'offline' });
    expect(mapAccountError(e(422, 'INVALID_CURRENT_PASSWORD'))).toEqual({ kind: 'wrongPassword' });
    expect(mapAccountError(e(401, 'INVALID_CREDENTIALS'))).toEqual({ kind: 'wrongPassword' });
    expect(mapAccountError(e(422, 'SAME_PASSWORD'))).toEqual({ kind: 'samePassword' });
    expect(mapAccountError(e(409, 'EMAIL_TAKEN'))).toEqual({ kind: 'emailTaken' });
    expect(mapAccountError(e(429, 'TOO_MANY_REQUESTS', 30))).toEqual({ kind: 'tooMany', retryAfterSec: 30, lockedUntil: null });
    expect(mapAccountError(e(500))).toEqual({ kind: 'unknown' });
  });
});

describe('mapAccountError: thời gian chờ từ body', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  it('429 đọc details.retryAfterSeconds, ưu tiên hơn Retry-After', () => {
    const err = { status: 429, code: 'OTP_RESEND_TOO_SOON', details: { retryAfterSeconds: 45 }, retryAfterSec: 60 };
    expect(mapAccountError(err, now)).toEqual({ kind: 'tooMany', retryAfterSec: 45, lockedUntil: null });
  });
  it('423 ACCOUNT_LOCKED đọc details.lockedUntil', () => {
    const until = new Date(now + 120_000).toISOString();
    expect(mapAccountError({ status: 423, code: 'ACCOUNT_LOCKED', details: { lockedUntil: until } }, now)).toEqual({ kind: 'tooMany', retryAfterSec: 120, lockedUntil: until });
  });
});

describe('xóa tài khoản (BR-33)', () => {
  it('tóm tắt mất gì từ số liệu hồ sơ', () => {
    expect(deletionSummary({ starTotal: 1250, currentStreak: 5, friendCount: 6 })).toEqual([
      { key: 'progress' },
      { key: 'starsStreak', stars: 1250, streak: 5 },
      { key: 'badges' },
      { key: 'friends', count: 6 },
    ]);
  });
  it('chỉ cho xóa khi đã nhập mật khẩu', () => {
    expect(canDelete('')).toBe(false);
    expect(canDelete('x')).toBe(true);
    // Tài khoản Google chưa có mật khẩu: phải gõ XÓA (CO-6).
    expect(canDelete('mật khẩu', false)).toBe(false);
    expect(canDelete('XÓA', false)).toBe(true);
  });

  it('isDeleteWord: XÓA, không phân biệt hoa thường, chấp nhận không dấu', () => {
    for (const w of ['XÓA', ' xóa ', 'Xóa', 'XOA', 'xoa']) expect(isDeleteWord(w)).toBe(true);
    for (const w of ['', 'XÓ', 'XÓAA', 'delete', 'XÓA TÀI KHOẢN']) expect(isDeleteWord(w)).toBe(false);
  });
});

describe('resendSecondsLeft', () => {
  it('làm tròn lên, không âm', () => {
    expect(resendSecondsLeft(10_500, 10_000)).toBe(1);
    expect(resendSecondsLeft(40_000, 10_000)).toBe(30);
    expect(resendSecondsLeft(5_000, 10_000)).toBe(0);
  });
});
