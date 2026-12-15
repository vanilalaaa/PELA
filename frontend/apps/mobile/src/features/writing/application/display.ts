import type { WritingSubmission } from './types';

export type PromptSource = WritingSubmission['promptSource'];

/** Chip nguồn đề: đề AI tạo (UC-24) và bài viết tự do có chip; đề trong kho không có. */
export type PromptSourceBadge = 'ai' | 'freeform' | null;

export function promptSourceBadge(source: PromptSource): PromptSourceBadge {
  if (source === 'ai_generated') return 'ai';
  if (source === 'freeform') return 'freeform';
  return null;
}

/** Nguồn đề của một nháp trên máy: không có đề là viết tự do. */
export const draftPromptSource = (prompt: { promptSource: 'ai_generated' | 'bank' } | null): PromptSource =>
  prompt ? prompt.promptSource : 'freeform';
