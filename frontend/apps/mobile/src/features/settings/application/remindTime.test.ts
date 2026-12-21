import { describe, expect, it } from 'vitest';
import { DEFAULT_REMIND_TIME, normalizeRemindTime } from './remindTime';

describe('normalizeRemindTime', () => {
  it('giữ giờ hợp lệ', () => expect(normalizeRemindTime('07:30')).toBe('07:30'));
  it('giá trị lỗi hoặc thiếu rơi về 20:00', () => {
    expect(DEFAULT_REMIND_TIME).toBe('20:00');
    expect(normalizeRemindTime('24:00')).toBe('20:00');
    expect(normalizeRemindTime('7:30')).toBe('20:00');
    expect(normalizeRemindTime(null)).toBe('20:00');
  });
});
