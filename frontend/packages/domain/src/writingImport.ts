/**
 * Nhập đề Writing từ tệp (UC-19, BR-34): kiểu thẻ đề và bộ kiểm từng thẻ.
 * Dùng chung cho admin-web và mock; server vẫn là nguồn đúng, lỗi server gộp với lỗi ở đây theo (itemIndex, field, code).
 * Mã lỗi (`code`) là khoá để giao diện tra chữ hiển thị; không có chữ hiển thị trong file này.
 */

/** Giới hạn số từ của một đề Writing (CHECK trong DB, không có setting). */
export const WRITING_WORD_LIMITS = { min: 20, max: 300 } as const;

export const WRITING_CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const WRITING_QUESTION_TYPES = ['paragraph', 'email', 'essay'] as const;
export type WritingQuestionType = (typeof WRITING_QUESTION_TYPES)[number];

/** Nguồn ghi chú chấm: lấy từ tệp hay do AI đề xuất (hiện tag "AI đề xuất"). */
export type WritingNoteSource = 'file' | 'ai';

export interface WritingDuplicate {
  itemId: string;
  /** 0–1, do server tính; client chỉ hiển thị. */
  similarity: number;
}

export interface WritingItemDraft {
  text: string;
  scoringNote: string;
  noteSource: WritingNoteSource;
  minWords: number;
  maxWords: number;
  topic: string;
  cefrLevel: string;
  questionType: string;
  duplicates: WritingDuplicate[];
  /** Server tính: thẻ đã khác kết quả trích gốc (để "Xử lý lại" hỏi trước khi ghi đè). Client chỉ đặt true tạm khi người dùng sửa. */
  edited?: boolean
}

export type WritingField = 'text' | 'scoringNote' | 'minWords' | 'maxWords' | 'wordRange' | 'topic' | 'cefrLevel' | 'questionType';

export interface WritingIssue {
  itemIndex: number;
  field: WritingField;
  code: string;
  /** Chỉ có khi lỗi đến từ server (câu của server dùng cho mã lạ). */
  message?: string;
}

export interface WritingRules {
  /** Topic cho phép; rỗng nghĩa là chưa biết danh sách (không kiểm TOPIC_UNKNOWN). */
  topics: readonly string[];
}

export const DEFAULT_WRITING_RULES: WritingRules = { topics: [] };

/** Kiểm một thẻ. Lỗi theo thứ tự ổn định: đề, ghi chú chấm, khoảng số từ, topic, cấp độ, loại bài. */
export function validateWritingItem(item: WritingItemDraft, rules: WritingRules, itemIndex: number): WritingIssue[] {
  const issues: WritingIssue[] = [];
  const add = (field: WritingField, code: string) => issues.push({ itemIndex, field, code });

  if (!item.text.trim()) add('text', 'TEXT_REQUIRED');
  if (!item.scoringNote.trim()) add('scoringNote', 'SCORING_NOTE_REQUIRED');

  const { min, max } = WRITING_WORD_LIMITS;
  const validInt = (n: number) => Number.isInteger(n);
  if (!validInt(item.minWords) || item.minWords < min) add('minWords', 'MIN_WORDS_TOO_LOW');
  if (!validInt(item.maxWords) || item.maxWords > max) add('maxWords', 'MAX_WORDS_TOO_HIGH');
  if (validInt(item.minWords) && validInt(item.maxWords) && item.minWords >= item.maxWords) add('wordRange', 'WORD_RANGE_INVERTED');

  const topic = item.topic.trim();
  if (!topic) add('topic', 'TOPIC_REQUIRED');
  else if (rules.topics.length > 0 && !rules.topics.includes(topic)) add('topic', 'TOPIC_UNKNOWN');

  if (!(WRITING_CEFR_LEVELS as readonly string[]).includes(item.cefrLevel.trim())) add('cefrLevel', 'CEFR_INVALID');
  if (!(WRITING_QUESTION_TYPES as readonly string[]).includes(item.questionType.trim())) add('questionType', 'QUESTION_TYPE_INVALID');
  return issues;
}

/** Kiểm cả danh sách thẻ. */
export function validateWritingItems(items: readonly WritingItemDraft[], rules: WritingRules): WritingIssue[] {
  return items.flatMap((item, i) => validateWritingItem(item, rules, i));
}

const issueKey = (i: WritingIssue) => `${i.itemIndex}|${i.field}|${i.code}`;

/** Gộp lỗi client và server, mỗi (thẻ, trường, mã) chỉ một lần. */
export function mergeWritingIssues(...lists: readonly (readonly WritingIssue[])[]): WritingIssue[] {
  const out = new Map<string, WritingIssue>();
  for (const list of lists) for (const i of list) if (!out.has(issueKey(i))) out.set(issueKey(i), i);
  return [...out.values()];
}
