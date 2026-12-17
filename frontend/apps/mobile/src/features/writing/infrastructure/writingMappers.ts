import type { WritingHistoryPageDto } from '../../../core/infrastructure/http/pendingContracts';
import type { WritingHistoryPage } from '../application';

/** `GET /practice/writing/history` (DTO tạm, API-53) → trang lịch sử. */
export const toWritingHistoryPage = (dto: WritingHistoryPageDto): WritingHistoryPage => ({
  items: dto.items,
  scoreTrend: dto.scoreTrend,
  topIssueCategories: dto.topIssueCategories,
  page: dto.page,
  limit: dto.limit,
  total: dto.total,
});
