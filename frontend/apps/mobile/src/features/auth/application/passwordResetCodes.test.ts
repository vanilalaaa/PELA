import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countdownSeconds } from '../../../core/application/countdown';
import { cooldownKey, createPasswordResetCodes, nextAfterResetRequest, type ResendCooldownStore } from './passwordResetCodes';

const NOW = Date.parse('2026-12-10T08:00:00Z');
const EMAIL = 'learner1@pela.local';

/** Lỗi như ApiRequestError của client: body `details` + header Retry-After đã đọc thành `retryAfterSec`. */
const tooSoon = (body?: number, header?: number) => ({
  status: 429,
  code: 'OTP_RESEND_TOO_SOON',
  ...(body === undefined ? {} : { details: { retryAfterSeconds: body } }),
  ...(header === undefined ? {} : { retryAfterSec: header }),
});

function setup(reply: () => Promise<void>) {
  const requestPasswordReset = vi.fn(reply);
  const saved = new Map<string, number>();
  const store: ResendCooldownStore = { get: (k) => saved.get(k) ?? null, set: (k, at) => void saved.set(k, at) };
  // Đồng hồ thật (Date.now) do vi.useFakeTimers điều khiển, như trên máy.
  const codes = createPasswordResetCodes({ requestPasswordReset }, store);
  return { codes, store, requestPasswordReset };
}

/** Số giây nút hiện, như useSecondsLeft: tính lại từ mốc, không trừ dần. */
const secondsLeft = (availableAt: number | null) => countdownSeconds(availableAt, Date.now(), Date.now());

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createPasswordResetCodes (Auth.Recover.Request, POST /auth/password/forgot)', () => {
  it('202 → sent, không khóa nút (chưa có API-89 nên không biết khoảng chờ)', async () => {
    const { codes, requestPasswordReset } = setup(async () => undefined);
    await expect(codes.request(EMAIL)).resolves.toEqual({ kind: 'sent' });
    expect(requestPasswordReset).toHaveBeenCalledWith(EMAIL);
    expect(codes.availableAt(EMAIL)).toBeNull();
  });

  it('429 OTP_RESEND_TOO_SOON: lưu mốc từ details.retryAfterSeconds, đếm ngược rồi mở khi hết giờ', async () => {
    const { codes } = setup(() => Promise.reject(tooSoon(45, 45)));
    const outcome = await codes.request(EMAIL);
    expect(outcome).toEqual({ kind: 'tooSoon', availableAt: NOW + 45_000 });
    expect(secondsLeft(codes.availableAt(EMAIL))).toBe(45);

    vi.advanceTimersByTime(1_000);
    expect(secondsLeft(codes.availableAt(EMAIL))).toBe(44);
    vi.advanceTimersByTime(43_500);
    expect(secondsLeft(codes.availableAt(EMAIL))).toBe(1);
    vi.advanceTimersByTime(500);
    expect(codes.availableAt(EMAIL)).toBeNull();
    expect(secondsLeft(codes.availableAt(EMAIL))).toBe(0);
  });

  it('vào nền 20 giây (timer không chạy) rồi quay lại: số giây vẫn đúng vì tính từ mốc', async () => {
    const { codes } = setup(() => Promise.reject(tooSoon(45)));
    const outcome = await codes.request(EMAIL);
    const availableAt = outcome.kind === 'tooSoon' ? outcome.availableAt : null;
    const lastTick = Date.now();
    // Chỉ đổi giờ hệ thống, không chạy interval: như JS bị dừng khi app ở nền.
    vi.setSystemTime(NOW + 20_000);
    expect(countdownSeconds(availableAt, lastTick, Date.now())).toBe(25);
  });

  it('rời màn rồi mở lại: đọc lại mốc theo email, không phân biệt hoa thường và khoảng trắng', async () => {
    const { codes, store } = setup(() => Promise.reject(tooSoon(60)));
    await codes.request(' Learner1@Pela.local ');
    expect(store.get(cooldownKey(EMAIL))).toBe(NOW + 60_000);
    vi.advanceTimersByTime(10_000);
    expect(secondsLeft(codes.availableAt(EMAIL))).toBe(50);
    expect(codes.availableAt('other@pela.local')).toBeNull();
  });

  it('chờ gần 1 giờ (quá số lần mỗi giờ) vẫn đếm đúng', async () => {
    const { codes } = setup(() => Promise.reject(tooSoon(3_301)));
    await codes.request(EMAIL);
    expect(secondsLeft(codes.availableAt(EMAIL))).toBe(3_301);
    vi.advanceTimersByTime(3_300_000);
    expect(secondsLeft(codes.availableAt(EMAIL))).toBe(1);
  });

  it('thiếu details.retryAfterSeconds → dùng header Retry-After', async () => {
    const { codes } = setup(() => Promise.reject(tooSoon(undefined, 30)));
    await expect(codes.request(EMAIL)).resolves.toEqual({ kind: 'tooSoon', availableAt: NOW + 30_000 });
    expect(secondsLeft(codes.availableAt(EMAIL))).toBe(30);
  });

  it('thiếu cả hai → tooSoon không mốc: hiện câu báo, không đếm, không khóa nút', async () => {
    const { codes } = setup(() => Promise.reject(tooSoon()));
    await expect(codes.request(EMAIL)).resolves.toEqual({ kind: 'tooSoon', availableAt: null });
    expect(codes.availableAt(EMAIL)).toBeNull();
  });

  it('503 AUTH_PROVIDER_UNAVAILABLE → failed, không khóa theo giờ', async () => {
    const error = { status: 503, code: 'AUTH_PROVIDER_UNAVAILABLE', retryAfterSec: 30 };
    const { codes } = setup(() => Promise.reject(error));
    await expect(codes.request(EMAIL)).resolves.toEqual({ kind: 'failed', error });
    expect(codes.availableAt(EMAIL)).toBeNull();
  });

  it('429 mã khác (TOO_MANY_REQUESTS) → failed, không khóa', async () => {
    const { codes } = setup(() => Promise.reject({ status: 429, code: 'TOO_MANY_REQUESTS', retryAfterSec: 30 }));
    await expect(codes.request(EMAIL)).resolves.toMatchObject({ kind: 'failed' });
    expect(codes.availableAt(EMAIL)).toBeNull();
  });
});

describe('nextAfterResetRequest (GAP-139: 44b và "Quên mật khẩu hiện tại?" ở Cài đặt)', () => {
  it('202 → mở màn nhập mã, không kèm câu báo', () => {
    expect(nextAfterResetRequest({ kind: 'sent' })).toEqual({ kind: 'openOtp' });
  });

  it('429 OTP_RESEND_TOO_SOON (có hoặc không có mốc) → vẫn mở màn nhập mã kèm câu báo, mã vừa nhận có thể còn hạn', () => {
    expect(nextAfterResetRequest({ kind: 'tooSoon', availableAt: 1_000 })).toEqual({ kind: 'openOtp', notice: 'resendTooSoon' });
    expect(nextAfterResetRequest({ kind: 'tooSoon', availableAt: null })).toEqual({ kind: 'openOtp', notice: 'resendTooSoon' });
  });

  it('lỗi khác (503, mất mạng) → ở lại màn hiện tại với đúng lỗi đó', () => {
    const error = { status: 503, code: 'AUTH_PROVIDER_UNAVAILABLE' };
    expect(nextAfterResetRequest({ kind: 'failed', error })).toEqual({ kind: 'failed', error });
  });
});
