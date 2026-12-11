import { describe, expect, it } from 'vitest';
import { nextQuota } from './quota';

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
