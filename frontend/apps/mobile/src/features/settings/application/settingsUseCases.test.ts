import { describe, expect, it } from 'vitest';
import { isValidAppReport, isValidRating, isValidRemindTime, notificationsSummary } from './settingsUseCases';

describe('settingsUseCases', () => {
  it('báo lỗi: không rỗng và ≤ 1.000 ký tự (UC-31)', () => {
    expect(isValidAppReport({ message: '   ' })).toBe(false);
    expect(isValidAppReport({ message: 'a' })).toBe(true);
    expect(isValidAppReport({ message: 'a'.repeat(1000) })).toBe(true);
    expect(isValidAppReport({ message: 'a'.repeat(1001) })).toBe(false);
  });

  it('đánh giá: 1–5 sao, góp ý ≤ 500 ký tự (UC-28)', () => {
    expect(isValidRating({ stars: 0, comment: null })).toBe(false);
    expect(isValidRating({ stars: 6, comment: null })).toBe(false);
    expect(isValidRating({ stars: 2.5, comment: null })).toBe(false);
    expect(isValidRating({ stars: 1, comment: null })).toBe(true);
    expect(isValidRating({ stars: 5, comment: 'a'.repeat(500) })).toBe(true);
    expect(isValidRating({ stars: 5, comment: 'a'.repeat(501) })).toBe(false);
  });

  it('giờ nhắc: HH:mm trong ngày', () => {
    expect(['00:00', '07:05', '20:00', '23:59'].every(isValidRemindTime)).toBe(true);
    expect(['24:00', '7:05', '20:60', '', '20-00'].some(isValidRemindTime)).toBe(false);
  });

  it('giá trị phụ hàng Thông báo theo công tắc chính', () => {
    expect(notificationsSummary({ masterEnabled: true })).toBe('on');
    expect(notificationsSummary({ masterEnabled: false })).toBe('off');
  });
});
