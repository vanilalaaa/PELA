import { describe, expect, it } from 'vitest';
import { applyCanonical } from './canonical';

const canon = { starTotal: 42, currentStreak: 5 };

describe('applyCanonical', () => {
  it('thay Sao và streak, giữ các trường khác', () => {
    expect(applyCanonical({ starTotal: 40, currentStreak: 4, cefrLevel: 'A2' }, canon)).toEqual({ starTotal: 42, currentStreak: 5, cefrLevel: 'A2' });
  });
  it('đã đúng thì trả nguyên đối tượng cũ', () => {
    const d = { starTotal: 42, currentStreak: 5 };
    expect(applyCanonical(d, canon)).toBe(d);
  });
  it('dữ liệu không có hai trường hoặc null thì để nguyên', () => {
    const roadmap = { topics: [] };
    expect(applyCanonical(roadmap, canon)).toBe(roadmap);
    expect(applyCanonical(null, canon)).toBeNull();
  });
});
