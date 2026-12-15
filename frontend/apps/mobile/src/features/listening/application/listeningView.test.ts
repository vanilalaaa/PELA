import { describe, expect, it } from 'vitest';
import { formatClock, hasTopicProgress } from './listeningView';

describe('formatClock', () => {
  it('đổi giây sang m:ss', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(9)).toBe('0:09');
    expect(formatClock(75)).toBe('1:15');
    expect(formatClock(59.2)).toBe('1:00');
  });
  it('giá trị không hợp lệ về 0:00', () => {
    expect(formatClock(Number.NaN)).toBe('0:00');
    expect(formatClock(-5)).toBe('0:00');
  });
});

describe('hasTopicProgress', () => {
  it('chỉ hiện khi server trả số bài đã nghe', () => {
    expect(hasTopicProgress(null, 8)).toBe(false);
    expect(hasTopicProgress(0, 8)).toBe(true);
    expect(hasTopicProgress(2, 0)).toBe(false);
  });
});
