import type { Schemas, paths } from '@pela/api-contract';
import type { WritingHistoryPageDto } from '../../../core/infrastructure/http/contractTypes';
import type { WritingHistoryPage, WritingPromptList, WritingQuotaSnapshot, WritingTopic } from '../application';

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

/** `GET /practice/writing/prompts` → danh sách đề gợi ý. */
export const toWritingPromptList = (prompts: Schemas['WritingBankPrompt'][]): WritingPromptList => ({ items: prompts });

/** `GET /practice/writing/quota` (API-54) → lượt chấm còn lại hôm nay. */
export const toWritingQuota = (dto: WritingQuotaDto): WritingQuotaSnapshot => ({ gradingsLeft: dto.gradingsLeftToday, dailyLimit: dto.dailyGradingLimit });

export type WritingTopicsDto = paths['/practice/writing/topics']['get']['responses'][200]['content']['application/json'];

/** `GET /practice/writing/topics` (API-55) → chủ đề của kho đề ở cấp hiện tại, giữ thứ tự server. */
export const toWritingTopics = (dto: WritingTopicsDto): WritingTopic[] =>
  dto.map((t) => ({ name: t.topic, promptCount: t.promptCount, doneCount: t.doneCount, preferred: t.preferred }));
