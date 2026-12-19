import { describe, expect, it } from 'vitest';
import cases from '@pela/fixtures/writing-import-cases.json';
import { mergeWritingIssues, validateWritingItem, validateWritingItems, type WritingItemDraft } from './writingImport';

describe('validateWritingItem: test vector dùng chung', () => {
  for (const c of cases.cases) {
    it(`${c.id}: ${c.description}`, () => {
      const issues = validateWritingItem(c.item as WritingItemDraft, cases.rules, 3);
      expect(issues.map((i) => ({ field: i.field, code: i.code }))).toEqual(c.expect);
      expect(issues.every((i) => i.itemIndex === 3)).toBe(true);
    });
  }
});

describe('không có danh sách topic', () => {
  it('bỏ qua TOPIC_UNKNOWN, vẫn đòi topic', () => {
    const item = { ...cases.cases[0]!.item, topic: 'Anything' } as WritingItemDraft;
    expect(validateWritingItem(item, { topics: [] }, 0)).toEqual([]);
    expect(validateWritingItem({ ...item, topic: ' ' }, { topics: [] }, 0).map((i) => i.code)).toEqual(['TOPIC_REQUIRED']);
  });
});

describe('validateWritingItems / mergeWritingIssues', () => {
  it('gắn đúng chỉ số thẻ', () => {
    const ok = cases.cases[0]!.item as WritingItemDraft;
    const issues = validateWritingItems([ok, { ...ok, text: '' }], cases.rules);
    expect(issues.map((i) => [i.itemIndex, i.code])).toEqual([[1, 'TEXT_REQUIRED']]);
  });
  it('gộp lỗi trùng (thẻ, trường, mã) một lần', () => {
    const a = { itemIndex: 0, field: 'text' as const, code: 'TEXT_REQUIRED' };
    expect(mergeWritingIssues([a], [{ ...a, message: 'server' }, { itemIndex: 1, field: 'topic', code: 'TOPIC_REQUIRED' }])).toHaveLength(2);
  });
});
