import type { paths } from '@pela/api-contract';
import type { WritingHistoryPageDto } from '../../../core/infrastructure/http/contractTypes';
import type { WritingBankPromptDto } from '../../../core/infrastructure/http/pendingContracts';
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

/**
 * `GET /practice/writing/prompts` → danh sách đề và lượt chấm còn lại. Lượt chấm là trường tạm trên từng đề (API-54):
 * lấy từ đề đầu tiên; danh sách rỗng hoặc server chưa trả thì null.
 */
export function toWritingPromptList(dto: WritingBankPromptDto[]): WritingPromptList {
  const first = dto[0];
  return {
    items: dto.map(({ gradingsLeftToday: _left, dailyGradingLimit: _limit, ...prompt }) => prompt),
    gradingsLeft: first?.gradingsLeftToday ?? null,
    dailyLimit: first?.dailyGradingLimit ?? null,
  };
}

export type WritingTopicsDto = paths['/practice/writing/topics']['get']['responses'][200]['content']['application/json'];

/** `GET /practice/writing/topics` (API-55) → chủ đề của kho đề ở cấp hiện tại, giữ thứ tự server. */
export const toWritingTopics = (dto: WritingTopicsDto): WritingTopic[] =>
  dto.map((t) => ({ name: t.topic, promptCount: t.promptCount, doneCount: t.doneCount, preferred: t.preferred }));
