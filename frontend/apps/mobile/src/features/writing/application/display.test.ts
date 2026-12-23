import { describe, expect, it } from 'vitest';
import { TITLE_MAX, draftPromptSource, normalizeTitle, promptSourceBadge, submissionTitle } from './display';

describe('promptSourceBadge: chip nguồn đề', () => {
  it('AI tạo và tự do có chip; đề trong kho không có', () => {
    expect(promptSourceBadge('ai_generated')).toBe('ai');
    expect(promptSourceBadge('freeform')).toBe('freeform');
    expect(promptSourceBadge('bank')).toBeNull();
  });

  it('nháp: không có đề là tự do; đề AI dự phòng (bank) không có chip', () => {
    expect(draftPromptSource(null)).toBe('freeform');
    expect(draftPromptSource({ promptSource: 'ai_generated' })).toBe('ai_generated');
    expect(promptSourceBadge(draftPromptSource({ promptSource: 'bank' }))).toBeNull();
  });
});

describe('submissionTitle: tên hiển thị của bài', () => {
  const free = (title: string | null, text: string) => submissionTitle({ promptSource: 'freeform', title, text });

  it('tự do có tiêu đề: dùng tiêu đề', () => {
    expect(free('  My   weekend ', 'Last weekend I went to the beach with my family.')).toBe('My weekend');
  });

  it('tự do không tiêu đề: 8 từ đầu + "…"', () => {
    expect(free(null, 'Last weekend I went to the beach with my family and friends.')).toBe('Last weekend I went to the beach with…');
  });

  it('bài ngắn hơn 8 từ: cả bài, không thêm "…"', () => {
    expect(free(null, '  I like   my city. ')).toBe('I like my city.');
    expect(free(null, 'one two three four five six seven eight')).toBe('one two three four five six seven eight');
  });

  it('tiêu đề chỉ khoảng trắng coi như không có; bài trống thì null', () => {
    expect(free('   ', 'Hello world')).toBe('Hello world');
    expect(free('  ', '   \n ')).toBeNull();
  });

  it('đề có sẵn hoặc AI: dùng nội dung đề, bỏ qua tiêu đề', () => {
    expect(submissionTitle({ promptSource: 'bank', promptText: 'Describe a trip.', title: 'x', text: 'y' })).toBe('Describe a trip.');
    expect(submissionTitle({ promptSource: 'ai_generated', promptText: 'Write about a plan.' })).toBe('Write about a plan.');
  });
});

describe('normalizeTitle', () => {
  it('cắt tối đa 100 ký tự theo openapi, gộp khoảng trắng, rỗng thì null', () => {
    expect(TITLE_MAX).toBe(100);
    expect(normalizeTitle('a'.repeat(120))).toHaveLength(TITLE_MAX);
    expect(normalizeTitle(' a \n b ')).toBe('a b');
    expect(normalizeTitle('   ')).toBeNull();
    expect(normalizeTitle(null)).toBeNull();
  });
});
