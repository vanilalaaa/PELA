import type { Schemas, paths } from '@pela/api-contract';

type HistoryResponse = paths['/practice/writing/history']['get']['responses'][200]['content']['application/json'];

/** Kiểu Writing theo OpenAPI (SRS 4.1.16 Writing submission, 4.1.29 issue, 4.1.30 vocab suggestion). */
export type WritingBankPrompt = Schemas['WritingBankPrompt'];
export type WritingPromptChoice = Schemas['WritingPromptChoice'];
export type GenerateWritingPromptInput = Schemas['GenerateWritingPromptRequest'];
/** Trường tạm `title` (API-56): tiêu đề không bắt buộc của bài viết tự do; openapi chưa có. */
export type WritingSubmitInput = Schemas['WritingSubmitRequest'] & { title?: string | null };
export type WritingSubmitResult = Schemas['WritingSubmitResult'];
/** Kết quả chấm kèm `title` tạm (API-56). */
export type WritingSubmission = Schemas['WritingSubmission'] & { title?: string | null };
export type WritingIssue = Schemas['WritingIssue'];
export type WritingVocabSuggestion = Schemas['WritingVocabSuggestion'];
/**
 * Một bài trong lịch sử, kèm trường tạm (API-56): `title` của bài tự do và `excerpt` (đoạn đầu bài viết) để hiện tên cho
 * bài tự do không có tiêu đề; lịch sử theo openapi không có nội dung bài.
 */
export type WritingHistoryItem = Omit<HistoryResponse['items'][number], 'promptSource'> & {
  /** openapi khai `string`; mapper thu về đúng ba nguồn đề. */
  promptSource: Schemas['WritingSubmission']['promptSource'];
  title?: string | null;
  excerpt?: string | null;
};
export type WritingHistory = Pick<HistoryResponse, 'scoreTrend' | 'topIssueCategories'> & { items: WritingHistoryItem[] };

/** Một trang lịch sử (`GET /practice/writing/history`; không gồm nháp). */
export interface WritingHistoryPage extends WritingHistory {
  page: number;
  limit: number;
  total: number;
}

export interface WritingHistoryQuery {
  page?: number;
  limit?: number;
}

export interface AddVocabSuggestionResult {
  suggestionId: string;
  status: 'added' | 'auto_added';
  vocabId: string;
  reviewCardId?: string | null;
}

/**
 * Chủ đề để chọn đề (`GET /practice/writing/topics`, API-55): chủ đề của kho đề Writing ở cấp hiện tại, không phải Topic
 * của lộ trình. Thứ tự do server quyết (hợp sở thích trước, rồi theo tên).
 */
export interface WritingTopic {
  name: string;
  /** Số đề đang dùng của chủ đề ở cấp hiện tại. */
  promptCount: number;
  /** Số đề người học đã có bài được chấm. */
  doneCount: number;
  /** Khớp một sở thích trong khảo sát. */
  preferred: boolean;
}

/** Danh sách đề gợi ý kèm lượt chấm còn lại hôm nay (Bảng 6.8; trường tạm API-54, có thể thiếu). */
export interface WritingPromptList {
  items: WritingBankPrompt[];
  gradingsLeft: number | null;
  dailyLimit: number | null;
}

export interface DismissVocabSuggestionResult {
  suggestionId: string;
  status: 'dismissed';
}
