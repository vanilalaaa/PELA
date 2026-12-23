import type { Schemas, paths } from '@pela/api-contract';
import type { WritingHistoryPageDto } from '../../../core/infrastructure/http/contractTypes';
import type { WritingHistoryPage, WritingPromptList, WritingTopic } from '../application';

/** Nguồn đề lạ (openapi khai `string`) coi như viết tự do. */
const toPromptSource = (value: string): 'bank' | 'ai_generated' | 'freeform' => (value === 'bank' || value === 'ai_generated' ? value : 'freeform');

/** `GET /practice/writing/history` → trang lịch sử (kèm `title`, `excerpt` của API-56). */
export const toWritingHistoryPage = (dto: WritingHistoryPageDto): WritingHistoryPage => ({
  items: dto.items.map((item) => ({ ...item, promptSource: toPromptSource(item.promptSource) })),
  scoreTrend: dto.scoreTrend,
  topIssueCategories: dto.topIssueCategories,
  page: dto.page,
  limit: dto.limit,
  total: dto.total,
});

export type WritingQuotaDto = paths['/practice/writing/quota']['get']['responses'][200]['content']['application/json'];

/**
 * `GET /practice/writing/prompts` + `GET /practice/writing/quota` (API-54) → danh sách đề và lượt chấm còn lại. Không đọc
 * được hạn mức thì lượt chấm là null (app giữ số cũ, hết lượt vẫn biết qua 429).
 */
export function toWritingPromptList(prompts: Schemas['WritingBankPrompt'][], quota: WritingQuotaDto | null): WritingPromptList {
  return { items: prompts, gradingsLeft: quota?.gradingsLeftToday ?? null, dailyLimit: quota?.dailyGradingLimit ?? null };
}

export type WritingTopicsDto = paths['/practice/writing/topics']['get']['responses'][200]['content']['application/json'];

/** `GET /practice/writing/topics` (API-55) → chủ đề của kho đề ở cấp hiện tại, giữ thứ tự server. */
export const toWritingTopics = (dto: WritingTopicsDto): WritingTopic[] =>
  dto.map((t) => ({ name: t.topic, promptCount: t.promptCount, doneCount: t.doneCount, preferred: t.preferred }));
