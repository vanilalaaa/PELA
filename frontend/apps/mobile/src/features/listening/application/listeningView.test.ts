import { describe, expect, it } from 'vitest';
import { dialogueSummary, formatClock, hasTopicProgress, splitBlank, evidenceLineIndex } from './listeningView';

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

describe('splitBlank', () => {
  it('tách quanh chỗ trống', () => {
    expect(splitBlank('Boarding starts at gate ____.')).toEqual({ before: 'Boarding starts at gate', after: '.', hasBlank: true });
    expect(splitBlank('___ is late')).toEqual({ before: '', after: 'is late', hasBlank: true });
  });
  it('không có chỗ trống', () => {
    expect(splitBlank('What time is it?')).toEqual({ before: 'What time is it?', after: '', hasBlank: false });
    expect(splitBlank('a __ b').hasBlank).toBe(false);
  });
});

describe('dialogueSummary', () => {
  it('lời thoại rỗng thì ẩn nhãn', () => {
    expect(dialogueSummary([])).toBeNull();
  });
  it('tên người nói theo thứ tự xuất hiện, không lặp; số lượt lời bằng số dòng', () => {
    const lines = [{ speaker: 'Linh' }, { speaker: 'Nam' }, { speaker: 'Linh' }];
    expect(dialogueSummary(lines)).toEqual({ speakers: ['Linh', 'Nam'], turns: 3 });
  });
  it('một người nói', () => {
    expect(dialogueSummary([{ speaker: 'Agent' }, { speaker: 'Agent' }])).toEqual({ speakers: ['Agent'], turns: 2 });
  });
});

describe('evidenceLineIndex', () => {
  const lines = ['a', 'b', 'c'];
  it('trả chỉ số nằm trong lời thoại', () => {
    expect(evidenceLineIndex({ evidenceLine: 0 }, lines)).toBe(0);
    expect(evidenceLineIndex({ evidenceLine: 2 }, lines)).toBe(2);
  });
  it.each([null, -1, 3, 1.5, Number.NaN])('không tô khi là %s', (evidenceLine) => {
    expect(evidenceLineIndex({ evidenceLine }, lines)).toBeNull();
  });
  it('không tô khi chưa có lời thoại', () => {
    expect(evidenceLineIndex({ evidenceLine: 0 }, [])).toBeNull();
  });
});
