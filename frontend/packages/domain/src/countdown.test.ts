import { describe, expect, it } from 'vitest';
import { clockOffsetMs, remainingMs } from './countdown';

describe('clockOffsetMs', () => {
  it('server nhanh hơn máy 5 giây → +5000', () => {
    expect(clockOffsetMs('2026-12-01T00:00:05Z', Date.parse('2026-12-01T00:00:00Z'))).toBe(5000);
  });
  it('chấp nhận định dạng header Date (RFC 9110)', () => {
    expect(clockOffsetMs('Tue, 01 Dec 2026 00:00:00 GMT', Date.parse('2026-12-01T00:00:03Z'))).toBe(-3000);
  });
  it('giá trị sai → 0', () => {
    expect(clockOffsetMs('không phải ngày', 123)).toBe(0);
  });
});

describe('remainingMs', () => {
  const deadline = '2026-12-01T00:15:00Z';
  it('tính theo giờ server = giờ máy + độ lệch', () => {
    const deviceNow = Date.parse('2026-12-01T00:00:00Z');
    expect(remainingMs(deadline, 0, deviceNow)).toBe(15 * 60_000);
    // máy chậm 1 phút so với server: còn ít hơn 1 phút
    expect(remainingMs(deadline, 60_000, deviceNow)).toBe(14 * 60_000);
  });
  it('không âm; mốc sai → 0', () => {
    expect(remainingMs(deadline, 0, Date.parse('2026-12-02T00:00:00Z'))).toBe(0);
    expect(remainingMs('x', 0, 0)).toBe(0);
  });
});
