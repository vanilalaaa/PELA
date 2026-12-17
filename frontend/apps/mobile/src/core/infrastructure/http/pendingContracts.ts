import type { Client, PelaClient, Schemas, paths } from '@pela/api-contract';

/**
 * DTO TẠM của mobile cho endpoint có trong docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md (Bảng 6.3–6.12)
 * nhưng chưa có trong `docs/api/openapi.yaml`. Viết theo quy ước của openapi (camelCase, lỗi chung `Error`,
 * danh sách `{items, …}`); mỗi mục ghi `// PENDING API-xx` (docs/api-requests.md).
 * Khi openapi có endpoint: xóa mục ở đây, chạy `pnpm gen:api` và đổi chỗ gọi sang `client` thường.
 */

/** Khuôn một phản hồi JSON của openapi-typescript. */
export type JsonResponse<T> = { headers: { [name: string]: unknown }; content: { 'application/json': T } };

type NoParams = { query?: never; header?: never; path?: never; cookie?: never };

// PENDING API-53 (lịch sử Writing): Bảng 6.8 ghi
// `GET /practice/writing/history` có phân trang; openapi ghi `GET /practice/writing/submissions` (`WritingHistory`, chỉ `limit`).
// Theo Bảng 6.8; các trường giữ như `WritingHistory`, thêm phân trang theo khuôn `GET /notifications`.
export type WritingHistoryPageDto = Omit<Schemas['WritingHistory'], 'items'> & {
  items: WritingHistoryItemDto[];
  page: number;
  limit: number;
  total: number;
};

// PENDING API-56 (tiêu đề bài viết tự do): `writing_submission.title` nullable khi `prompt_source = freeform`, tối đa 80 ký
// tự. Có trong body nộp bài, kết quả chấm và từng mục lịch sử; lịch sử thêm `excerpt` (đoạn đầu bài viết) để hiện tên cho
// bài tự do không có tiêu đề. Server cũ bỏ qua trường lạ nên gửi kèm được ngay.
export type WritingSubmitRequestDto = Schemas['WritingSubmitRequest'] & { title?: string | null };
export type WritingSubmissionDto = Schemas['WritingSubmission'] & { title?: string | null };
export type WritingHistoryItemDto = Schemas['WritingHistory']['items'][number] & { title?: string | null; excerpt?: string | null };

// PENDING API-54 (lượt chấm còn lại trong ngày): Bảng 6.8 ghi `GET /practice/writing/prompts` trả "kèm số lượt chấm còn
// lại trong ngày", openapi chỉ trả mảng `WritingBankPrompt`. Phản hồi là mảng nên trường tạm đặt trên từng đề (cùng giá
// trị), không bắt buộc: thiếu thì app chỉ biết hết lượt khi nhận 429.
export type WritingBankPromptDto = Schemas['WritingBankPrompt'] & {
  gradingsLeftToday?: number | null;
  dailyGradingLimit?: number | null;
};

// PENDING API-5 (bỏ qua từ gợi ý): Bảng 6.8 có `POST /practice/writing/vocab-suggestions/{suggestionId}/dismiss`,
// openapi chưa có. Khuôn theo `.../add`: trả trạng thái mới; 404 SUGGESTION_NOT_FOUND, 409 SUGGESTION_ALREADY_ADDED.
export interface DismissVocabSuggestionDto {
  suggestionId: string;
  status: 'dismissed';
}

// PENDING API-57 (Listening: tiến độ topic, đáp án và giải thích tiếng Việt trong chi tiết bài): endpoint có trong openapi,
// chỉ thêm trường tạm, không bắt buộc (server cũ không trả thì app chạy như trước).
// (1) `GET /practice/listening/topics` thêm `completedCount` (số bài đã làm xong) và `bestStars` (sao cao nhất của topic): tiến độ theo
//     chủ đề (Bảng 6.7 "theo cấp độ và tiến độ").
// (2) `GET /practice/listening/clips/{clipId}`: mỗi câu hỏi thêm `correctAnswer` (A-D) và `explanation` (tiếng Việt) để hiện giải thích
//     ngay sau từng câu, kể cả offline (SRS Listening.Answer.Explain). Trái dòng "chưa trả đáp án trước khi nộp" của tài liệu kiến
//     trúc (Bảng 6.7); Star vẫn do server chấm lại từ đáp án thô (BR-23).
// (3) cùng endpoint thêm `transcript` [{speaker, en, vi}]: nút "Xem chi tiết đoạn hội thoại" sau mỗi câu đã trả lời (Figma 38b) và nhãn
//     "{người nói} · n lượt lời" ở 38d. Mỗi câu hỏi thêm `evidenceLine` (chỉ số từ 0 trong transcript, có thể null) để tô câu làm căn cứ.
//      Kết quả nộp bài vẫn trả `transcript` như openapi (BR-37).
export type ListeningTopicDto = { topic: string; clipCount: number; completedCount?: number | null; bestStars?: number | null };
export type ListeningClipViewDto = Omit<Schemas['ListeningClipView'], 'questions'> & {
  transcript?: { speaker: string; en: string; vi: string }[] | null;
  questions: (Schemas['ListeningClipView']['questions'][number] & { correctAnswer?: string | null; explanation?: string | null; evidenceLine?: number | null })[];
};

/** Các endpoint chờ đặc tả; thêm theo từng feature. */
export interface PendingPaths {
  // PENDING API-53
  '/practice/writing/history': {
    parameters: NoParams;
    get: {
      parameters: { query?: { page?: number; limit?: number }; header?: never; path?: never; cookie?: never };
      requestBody?: never;
      responses: { 200: JsonResponse<WritingHistoryPageDto> };
    };
  };
  // PENDING API-5
  '/practice/writing/vocab-suggestions/{suggestionId}/dismiss': {
    parameters: NoParams;
    post: {
      parameters: { query?: never; header?: never; path: { suggestionId: string }; cookie?: never };
      requestBody?: never;
      responses: {
        200: JsonResponse<DismissVocabSuggestionDto>;
        404: JsonResponse<Schemas['Error']>;
        409: JsonResponse<Schemas['Error']>;
      };
    };
  };
}

/** Mọi đường dẫn mobile được gọi: openapi và DTO tạm. */
export type ContractPaths = paths & PendingPaths;

/** Client có kiểu cho endpoint tạm (cùng `fetch`, middleware và base URL với client chính). */
export const pending = (client: PelaClient) => client as unknown as Client<PendingPaths>;
