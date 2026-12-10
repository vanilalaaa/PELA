import type {
  AddVocabSuggestionResult,
  DismissVocabSuggestionResult,
  GenerateWritingPromptInput,
  WritingHistoryPage,
  WritingHistoryQuery,
  WritingPromptChoice,
  WritingPromptList,
  WritingSubmission,
  WritingSubmitInput,
  WritingSubmitResult,
  WritingTopic,
} from './types';

/** Cổng ra Writing (UC-10, UC-23, UC-24). Chấm điểm, sao, lượt/ngày do server quyết (BR-23, BR-29). */
export interface WritingRepository {
  /** Chủ đề ở cấp hiện tại của người học (GET /roadmap; API-55 xin endpoint riêng). */
  listTopics(): Promise<WritingTopic[]>;
  /** Đề gợi ý theo topic; server tự lọc theo trình độ hiện tại (không có tham số level). */
  listPrompts(topic: string, limit?: number): Promise<WritingPromptList>;
  /** Luôn trả một đề: đề AI (RAG) hoặc đề có sẵn kèm fallbackReason (BR-7). */
  generatePrompt(input: GenerateWritingPromptInput): Promise<WritingPromptChoice>;
  /** `submissionId` do client sinh; gửi lại cùng id là an toàn. */
  submit(input: WritingSubmitInput): Promise<WritingSubmitResult>;
  getSubmission(submissionId: string): Promise<WritingSubmission>;
  /** Bài mới nhất trước; `scoreTrend` cũ → mới. */
  getHistory(query?: WritingHistoryQuery): Promise<WritingHistoryPage>;
  addVocabSuggestion(suggestionId: string): Promise<AddVocabSuggestionResult>;
  /** Bỏ qua từ gợi ý (Bảng 6.8; DTO tạm API-5). */
  dismissVocabSuggestion(suggestionId: string): Promise<DismissVocabSuggestionResult>;
}
