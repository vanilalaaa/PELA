import { describe, expect, it } from 'vitest';
import { toCefrLevel } from './cefrMapper';

describe('toCefrLevel', () => {
  it.each(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])('giữ nguyên %s', (level) => {
    expect(toCefrLevel(level)).toBe(level);
  });

  it('chấp nhận chữ thường và khoảng trắng hai đầu', () => {
    expect(toCefrLevel(' b1 ')).toBe('B1');
  });

  it.each([null, undefined, '', 'A3', 'beginner'])('giá trị %s → null (chưa xếp cấp)', (value) => {
    expect(toCefrLevel(value)).toBeNull();
  });
});
