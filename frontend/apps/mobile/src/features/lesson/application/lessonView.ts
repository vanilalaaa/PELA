import type { LessonContent, LessonQuestionItem } from './types';
import type { LessonSessionState } from './lessonSession';
import type { Vocabulary } from '../../../domain/types';

/** Số mục theo dạng trong bài (màn 24 "Các dạng bài đã luyện"). */
export function countKinds(content: LessonContent) {
  const c = { card: 0, mcq: 0, listen_choose: 0, spelling: 0, fill_blank: 0 };
  for (const i of content.items) {
    if (i.kind === 'card') c.card += 1;
    else c[i.type] += 1;
  }
  return c;
}

export function vocabOf(content: LessonContent, vocabId: string): Vocabulary | null {
  return content.vocabulary.find((v) => v.vocabId === vocabId) ?? null;
}

/** Thứ tự câu hiện tại (1-based) trên tổng số câu: câu đã qua + 1. */
export function questionNumber(state: LessonSessionState, content: LessonContent): { n: number; total: number } {
  const total = content.items.filter((i) => i.kind === 'question').length;
  return { n: Math.min(state.passed.length + 1, total), total };
}

/** Câu điền từ: tách câu quanh `___` (chỉ ô đầu tiên). */
export function splitBlank(prompt: string): { before: string; after: string } {
  const i = prompt.indexOf('___');
  if (i < 0) return { before: prompt, after: '' };
  return { before: prompt.slice(0, i).trimEnd(), after: prompt.slice(i + 3) };
}

/**
 * Câu ghép chữ: số ô = độ dài đáp án; `picked` là chỉ số chữ cái đã chọn theo thứ tự. Trả chuỗi đã ghép và
 * các chỉ số chữ đã dùng.
 */
export function spellingState(item: LessonQuestionItem, picked: readonly number[]) {
  const slots = item.correctAnswer.length;
  const letters = picked.map((i) => item.options[i] ?? '');
  return { slots, word: letters.join(''), used: new Set(picked), full: picked.length >= slots };
}

/** Viết hoa chữ cái đầu (tiêu đề thẻ từ). */
export const capitalize = (w: string) => (w ? w[0]!.toUpperCase() + w.slice(1) : w);

/** Tách câu ví dụ để tô màu từ đang học (không phân biệt hoa thường). */
export function highlight(sentence: string, word: string): { text: string; hit: boolean }[] {
  if (!word) return [{ text: sentence, hit: false }];
  const re = new RegExp(`(${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
  return sentence
    .split(re)
    .filter(Boolean)
    .map((text) => ({ text, hit: text.toLowerCase() === word.toLowerCase() }));
}
