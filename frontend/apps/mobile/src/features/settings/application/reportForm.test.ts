import { describe, expect, it } from 'vitest';
import { REPORT_CATEGORIES, canSubmitReport } from './reportForm';

describe('canSubmitReport', () => {
  it('cần chọn loại và có nội dung', () => {
    expect(canSubmitReport(null, 'abc')).toBe(false);
    expect(canSubmitReport('bug', '   ')).toBe(false);
    expect(canSubmitReport('bug', 'abc')).toBe(true);
  });
  it('nội dung tối đa 1.000 ký tự sau khi cắt khoảng trắng', () => {
    expect(canSubmitReport('other', 'a'.repeat(1000))).toBe(true);
    expect(canSubmitReport('other', 'a'.repeat(1001))).toBe(false);
  });
  it('bốn loại theo openapi', () => {
    expect(REPORT_CATEGORIES).toEqual(['bug', 'wrong_content', 'suggestion', 'other']);
  });
});
