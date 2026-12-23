import { describe, expect, it } from 'vitest';
import { nextQuota, quotaLabel, showQuotaHeld } from './quota';

describe('nextQuota: giữ số lượt chấm gần nhất (API-54)', () => {
  it('lấy số mới khi server trả', () => {
    expect(nextQuota(null, { gradingsLeft: 4, dailyLimit: 5 })).toEqual({ left: 4, limit: 5 });
    expect(nextQuota({ left: 4, limit: 5 }, { gradingsLeft: 0, dailyLimit: 5 })).toEqual({ left: 0, limit: 5 });
  });

  it('không đọc được hạn mức: giữ số cũ; lỗi ngay lần đầu thì vẫn null nên chip ẩn, không hiện 0', () => {
    const prev = { left: 3, limit: 5 };
    expect(nextQuota(prev, null)).toBe(prev);
    expect(nextQuota(null, null)).toBeNull();
    expect(quotaLabel(nextQuota(null, null))).toBeNull();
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

describe('quotaLabel', () => {
  it('chưa biết số lượt thì không hiện gì', () => {
    expect(quotaLabel(null)).toBeNull();
  });
  it('có hạn mức thì hiện x/y, không có thì chỉ hiện số còn lại', () => {
    expect(quotaLabel({ left: 4, limit: 5 })).toEqual({ key: 'writing.hub.quota', values: { left: 4, limit: 5 }, exhausted: false });
    expect(quotaLabel({ left: 2, limit: null })).toEqual({ key: 'writing.hub.quotaLeft', values: { left: 2 }, exhausted: false });
  });
  it('còn 0 lượt thì đánh dấu cảnh báo', () => {
    expect(quotaLabel({ left: 0, limit: 5 })?.exhausted).toBe(true);
  });
});
