import { describe, expect, it } from 'vitest';
import { nextQuota, showQuotaHeld } from './quota';

describe('nextQuota: giữ số lượt chấm gần nhất (API-54)', () => {
  it('lấy số mới khi server trả', () => {
    expect(nextQuota(null, { gradingsLeft: 4, dailyLimit: 5 })).toEqual({ left: 4, limit: 5 });
    expect(nextQuota({ left: 4, limit: 5 }, { gradingsLeft: 0, dailyLimit: 5 })).toEqual({ left: 0, limit: 5 });
  });

  it('giữ số cũ khi danh sách rỗng hoặc thiếu trường', () => {
    const prev = { left: 3, limit: 5 };
    expect(nextQuota(prev, { gradingsLeft: null, dailyLimit: null })).toBe(prev);
    expect(nextQuota(null, { gradingsLeft: null, dailyLimit: null })).toBeNull();
  });

  it('thiếu hạn mức thì giữ hạn mức đã biết', () => {
    expect(nextQuota({ left: 3, limit: 5 }, { gradingsLeft: 2, dailyLimit: null })).toEqual({ left: 2, limit: 5 });
    expect(nextQuota(null, { gradingsLeft: 2, dailyLimit: null })).toEqual({ left: 2, limit: null });
  });
});

describe('showQuotaHeld: nhãn "Chờ lượt chấm" trên thẻ nháp', () => {
  const held = { status: 'quotaHeld' as const };
  it('ẩn khi còn lượt chấm', () => {
    expect(showQuotaHeld(held, { left: 3, limit: 5 })).toBe(false);
    expect(showQuotaHeld(held, { left: 1, limit: null })).toBe(false);
  });
  it('hiện khi hết lượt hoặc chưa biết số lượt', () => {
    expect(showQuotaHeld(held, { left: 0, limit: 5 })).toBe(true);
    expect(showQuotaHeld(held, null)).toBe(true);
  });
  it('nháp đang viết không có nhãn', () => {
    expect(showQuotaHeld({ status: 'editing' }, { left: 0, limit: 5 })).toBe(false);
  });
});
