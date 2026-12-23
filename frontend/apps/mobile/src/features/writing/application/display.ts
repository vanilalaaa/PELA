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

/** Tiêu đề bài viết tự do tối đa 100 ký tự (openapi `maxLength: 100`, API-56). */
export const TITLE_MAX = 100;
/** Số từ đầu bài dùng làm tên khi bài tự do không có tiêu đề. */
export const EXCERPT_WORDS = 8;

/** Tiêu đề người học gõ: bỏ khoảng trắng thừa, cắt TITLE_MAX ký tự; rỗng thì null. */
export function normalizeTitle(raw: string | null | undefined): string | null {
  const t = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX).trim();
  return t ? t : null;
}

/**
 * Tên hiển thị của một bài: đề có sẵn/AI → nội dung đề; tự do → tiêu đề nếu có, không thì EXCERPT_WORDS từ đầu bài + "…"
 * (bài ngắn hơn thì cả bài, không thêm "…"). Không có gì để hiện thì null (màn dùng nhãn "Bài viết tự do").
 */
export function submissionTitle(x: {
  promptSource: PromptSource;
  promptText?: string | null;
  title?: string | null;
  text?: string | null;
}): string | null {
  if (x.promptSource !== 'freeform') return x.promptText?.trim() || null;
  const title = normalizeTitle(x.title);
  if (title) return title;
  const words = (x.text ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  return words.length > EXCERPT_WORDS ? `${words.slice(0, EXCERPT_WORDS).join(' ')}…` : words.join(' ');
}
