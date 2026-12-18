import { countWords } from '@pela/domain';
import type { WritingBankPrompt, WritingPromptChoice } from './types';

/**
 * Khoảng số từ khi không có khoảng hẹp hơn của đề (Writing.Submit.Limit: 20–300 từ). Không phải cấu hình: API-35 ghi
 * `20 ≤ minWords ≤ maxWords ≤ 300` là ràng buộc CHECK của DB, không có system_setting. Server vẫn kiểm lại (422).
 */
export const DEFAULT_WORD_RANGE = { minWords: 20, maxWords: 300 } as const;

export interface WordRange {
  minWords: number;
  maxWords: number;
}

/** Khoảng số từ của đề (thiếu đầu nào thì lấy mặc định); `null` = viết tự do. */
export function wordRangeOf(prompt: Pick<WritingPromptChoice | WritingBankPrompt, 'minWords' | 'maxWords'> | null): WordRange {
  return {
    minWords: prompt?.minWords ?? DEFAULT_WORD_RANGE.minWords,
    maxWords: prompt?.maxWords ?? DEFAULT_WORD_RANGE.maxWords,
  };
}

export type WordCountStatus = 'empty' | 'tooShort' | 'ok' | 'tooLong';

export interface WordCountCheck {
  count: number;
  status: WordCountStatus;
  range: WordRange;
}

/** Đếm từ bằng quy tắc chung với server (@pela/domain, test vector word-count-cases.json) và so với khoảng của đề. */
export function checkWordCount(text: string, range: WordRange): WordCountCheck {
  const count = countWords(text);
  const status: WordCountStatus = count === 0 ? 'empty' : count < range.minWords ? 'tooShort' : count > range.maxWords ? 'tooLong' : 'ok';
  return { count, status, range };
}

/** Đổi đề trong danh sách gợi ý sang đề đã chọn (dùng chung khuôn với đề AI để nộp đúng promptSource). */
export function choiceFromBankPrompt(prompt: WritingBankPrompt): WritingPromptChoice {
  return {
    promptSource: 'bank',
    promptText: prompt.text,
    cacheHit: false,
    questionId: prompt.questionId,
    ragCacheId: null,
    taskType: prompt.taskType ?? null,
    minWords: prompt.minWords ?? null,
    maxWords: prompt.maxWords ?? null,
    fallbackReason: null,
  };
}
