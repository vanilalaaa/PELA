import { describe, expect, it } from 'vitest';
import { readErrorWait } from './errorWait';

const NOW = Date.parse('2026-12-01T00:00:00Z');

describe('readErrorWait', () => {
  it('details.retryAfterSeconds (429) ưu tiên hơn header Retry-After', () => {
    expect(readErrorWait({ status: 429, details: { retryAfterSeconds: 42 }, retryAfterSec: 10 }, NOW)).toEqual({ retryAfterSec: 42, lockedUntil: null });
  });

  it('không có body thì dùng header', () => {
    expect(readErrorWait({ status: 429, retryAfterSec: 10 }, NOW)).toEqual({ retryAfterSec: 10, lockedUntil: null });
  });

  it('423 lockedUntil: trả mốc mở khóa và số giây còn lại (làm tròn lên), ưu tiên hơn header', () => {
    const until = new Date(NOW + 90_500).toISOString();
    expect(readErrorWait({ status: 423, details: { lockedUntil: until }, retryAfterSec: 5 }, NOW)).toEqual({ retryAfterSec: 91, lockedUntil: until });
  });

  it('lockedUntil đã qua hoặc sai định dạng: bỏ qua', () => {
    expect(readErrorWait({ status: 423, details: { lockedUntil: '2026-11-30T00:00:00Z' } }, NOW)).toEqual({ retryAfterSec: null, lockedUntil: '2026-11-30T00:00:00Z' });
    expect(readErrorWait({ status: 423, details: { lockedUntil: 'abc' } }, NOW)).toEqual({ retryAfterSec: null, lockedUntil: null });
  });

  it('giá trị không hợp lệ, details là mảng, lỗi không phải object', () => {
    expect(readErrorWait({ details: { retryAfterSeconds: -3 }, retryAfterSec: 0 }, NOW)).toEqual({ retryAfterSec: null, lockedUntil: null });
    expect(readErrorWait({ details: [{ field: 'x' }] }, NOW)).toEqual({ retryAfterSec: null, lockedUntil: null });
    expect(readErrorWait(null, NOW)).toEqual({ retryAfterSec: null, lockedUntil: null });
    expect(readErrorWait('lỗi', NOW)).toEqual({ retryAfterSec: null, lockedUntil: null });
  });
});
