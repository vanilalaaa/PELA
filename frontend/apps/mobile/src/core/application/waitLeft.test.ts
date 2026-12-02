import { describe, expect, it } from 'vitest';
import { waitLeft } from './countdown';

const NOW = Date.parse('2026-12-01T00:00:00Z');
const H = 3_600_000;

describe('waitLeft (BR-32, UC-25 E3)', () => {
  it('hết chờ hoặc không có mốc → null', () => {
    expect(waitLeft(null, NOW)).toBeNull();
    expect(waitLeft('2026-11-30T00:00:00Z', NOW)).toBeNull();
    expect(waitLeft('2026-12-01T00:00:00Z', NOW)).toBeNull();
    expect(waitLeft('không phải ngày', NOW)).toBeNull();
  });

  it('từ 1 ngày trở lên: số ngày làm tròn lên', () => {
    expect(waitLeft(new Date(NOW + 24 * H).toISOString(), NOW)).toEqual({ unit: 'days', count: 1 });
    expect(waitLeft(new Date(NOW + 24 * H + 1).toISOString(), NOW)).toEqual({ unit: 'days', count: 2 });
    expect(waitLeft('2026-12-11T00:00:00Z', NOW)).toEqual({ unit: 'days', count: 10 });
  });

  it('dưới 1 ngày: số giờ làm tròn lên, tối thiểu 1', () => {
    expect(waitLeft(new Date(NOW + 23 * H + 1).toISOString(), NOW)).toEqual({ unit: 'hours', count: 24 });
    expect(waitLeft(new Date(NOW + 5 * 60_000).toISOString(), NOW)).toEqual({ unit: 'hours', count: 1 });
  });
});
