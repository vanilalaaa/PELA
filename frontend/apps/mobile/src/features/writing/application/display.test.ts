import { describe, expect, it } from 'vitest';
import { draftPromptSource, promptSourceBadge } from './display';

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
