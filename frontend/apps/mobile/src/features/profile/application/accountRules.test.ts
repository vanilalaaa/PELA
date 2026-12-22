import { describe, expect, it } from 'vitest';
import { countdownSeconds, passwordChangeFailure, canDelete, isDeleteWord, deletionSummary, mapAccountError, resendSecondsLeft, sendDeleteOtp } from './accountRules';

const e = (status: number, code = '', retryAfterSec: number | null = null) => ({ status, code, retryAfterSec });

describe('mapAccountError (API-25)', () => {
  it('ánh xạ theo mã', () => {
    expect(mapAccountError(e(0))).toEqual({ kind: 'offline' });
    expect(mapAccountError(e(422, 'INVALID_CURRENT_PASSWORD'))).toEqual({ kind: 'wrongPassword' });
    expect(mapAccountError(e(401, 'INVALID_CREDENTIALS'))).toEqual({ kind: 'wrongPassword' });
    expect(mapAccountError(e(422, 'SAME_PASSWORD'))).toEqual({ kind: 'samePassword' });
    expect(mapAccountError(e(409, 'EMAIL_TAKEN'))).toEqual({ kind: 'emailTaken' });
    expect(mapAccountError(e(409, 'PASSWORD_NOT_SET'))).toEqual({ kind: 'passwordNotSet' });
    expect(mapAccountError(e(401, 'REAUTH_REQUIRED'))).toEqual({ kind: 'reauthRequired' });
    expect(mapAccountError(e(429, 'TOO_MANY_REQUESTS', 30))).toEqual({ kind: 'tooMany', retryAfterSec: 30, lockedUntil: null });
    expect(mapAccountError(e(500))).toEqual({ kind: 'unknown' });
  });
});

describe('mapAccountError: OTP (ADR 0013)', () => {
  it('OTP_EXPIRED → otpExpired (không lẫn với mã sai INVALID_OTP)', () => {
    expect(mapAccountError(e(422, 'OTP_EXPIRED'))).toEqual({ kind: 'otpExpired' });
    expect(mapAccountError(e(422, 'INVALID_OTP'))).toEqual({ kind: 'wrongConfirmation' });
  });
  it('OTP_RESEND_TOO_SOON (429): lấy giây từ details, dự phòng Retry-After, không phải tooMany', () => {
    expect(mapAccountError({ status: 429, code: 'OTP_RESEND_TOO_SOON', details: { retryAfterSeconds: 40 }, retryAfterSec: 60 })).toEqual({ kind: 'otpResendTooSoon', retryAfterSec: 40 });
    expect(mapAccountError(e(429, 'OTP_RESEND_TOO_SOON', 55))).toEqual({ kind: 'otpResendTooSoon', retryAfterSec: 55 });
    expect(mapAccountError(e(429, 'OTP_RESEND_TOO_SOON'))).toEqual({ kind: 'otpResendTooSoon', retryAfterSec: null });
  });
});

describe('passwordChangeFailure (44, bước 2)', () => {
  it('reauthToken hết hạn: về bước 1 với thông báo riêng, không phải lỗi chung', () => {
    expect(passwordChangeFailure(mapAccountError(e(401, 'REAUTH_REQUIRED')))).toEqual({ step: 1, field: 'reauthExpired' });
  });
  it('sai mật khẩu hiện tại về bước 1; trùng mật khẩu cũ ở lại bước 2; lỗi khác là banner', () => {
    expect(passwordChangeFailure({ kind: 'wrongPassword' })).toEqual({ step: 1, field: 'wrongPassword' });
    expect(passwordChangeFailure({ kind: 'samePassword' })).toEqual({ step: 2, field: 'samePassword' });
    expect(passwordChangeFailure({ kind: 'offline' })).toEqual({ step: 2, alert: { kind: 'offline' } });
  });
});

describe('countdownSeconds', () => {
  it('mốc đếm cũ hơn giờ thật (mở màn từ 100 giây trước): không hiện quá thời gian chờ 60 giây', () => {
    const real = 100_000;
    expect(countdownSeconds(real + 60_000, real - 100_000, real)).toBe(60);
  });
  it('mốc đếm mới hơn thì dùng mốc đếm; không có mốc thì 0', () => {
    expect(countdownSeconds(160_000, 130_000, 120_000)).toBe(30);
    expect(countdownSeconds(null, 0, 0)).toBe(0);
  });
});

describe('sendDeleteOtp', () => {
  const repo = (err?: unknown) => ({ requestDeleteOtp: async () => { if (err) throw err; } });
  it('gửi được: chờ 60 giây mặc định rồi mới gửi lại', async () => {
    await expect(sendDeleteOtp(repo())).resolves.toEqual({ kind: 'sent', waitSec: 60 });
  });
  it('429 OTP_RESEND_TOO_SOON không phải lỗi: ở lại ô nhập mã, chờ theo details, dự phòng Retry-After rồi 60 giây', async () => {
    await expect(sendDeleteOtp(repo({ status: 429, code: 'OTP_RESEND_TOO_SOON', details: { retryAfterSeconds: 33 }, retryAfterSec: 60 }))).resolves.toEqual({ kind: 'tooSoon', waitSec: 33 });
    await expect(sendDeleteOtp(repo(e(429, 'OTP_RESEND_TOO_SOON', 20)))).resolves.toEqual({ kind: 'tooSoon', waitSec: 20 });
    await expect(sendDeleteOtp(repo(e(429, 'OTP_RESEND_TOO_SOON')))).resolves.toEqual({ kind: 'tooSoon', waitSec: 60 });
  });
  it('lỗi khác trả lại loại lỗi để màn báo', async () => {
    await expect(sendDeleteOtp(repo(e(0)))).resolves.toEqual({ kind: 'error', error: { kind: 'offline' } });
    await expect(sendDeleteOtp(repo(e(429, 'TOO_MANY_REQUESTS', 30)))).resolves.toEqual({ kind: 'error', error: { kind: 'tooMany', retryAfterSec: 30, lockedUntil: null } });
  });
});

describe('mapAccountError: thời gian chờ từ body', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  it('429 đọc details.retryAfterSeconds, ưu tiên hơn Retry-After', () => {
    const err = { status: 429, code: 'TOO_MANY_REQUESTS', details: { retryAfterSeconds: 45 }, retryAfterSec: 60 };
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
