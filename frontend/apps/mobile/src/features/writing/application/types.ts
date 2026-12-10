import type { Schemas } from '@pela/api-contract';

/** Kiểu Writing theo OpenAPI (SRS 4.1.16 Writing submission, 4.1.29 issue, 4.1.30 vocab suggestion). */
export type WritingBankPrompt = Schemas['WritingBankPrompt'];
export type WritingPromptChoice = Schemas['WritingPromptChoice'];
export type GenerateWritingPromptInput = Schemas['GenerateWritingPromptRequest'];
export type WritingSubmitInput = Schemas['WritingSubmitRequest'];
export type WritingSubmitResult = Schemas['WritingSubmitResult'];
export type WritingSubmission = Schemas['WritingSubmission'];
export type WritingIssue = Schemas['WritingIssue'];
export type WritingVocabSuggestion = Schemas['WritingVocabSuggestion'];
export type WritingHistory = Schemas['WritingHistory'];

/** Một trang lịch sử (Bảng 6.8 có phân trang; docs/api-requests.md API-53). */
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

/** Chủ đề để chọn đề (lấy từ lộ trình ở cấp hiện tại; endpoint riêng cho Writing chờ API-55). */
export interface WritingTopic {
  topicId: string;
  name: string;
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
