import type { Schemas, paths } from '@pela/api-contract';

/**
 * DTO TẠM của mobile cho endpoint có trong docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md (Bảng 6.3–6.12)
 * nhưng chưa có trong `docs/api/openapi.yaml`. Viết theo quy ước của openapi (camelCase, lỗi chung `Error`,
 * danh sách `{items, …}`); mỗi mục ghi `// PENDING API-xx` (docs/api-requests.md).
 * Khi openapi có endpoint: xóa mục ở đây, chạy `pnpm gen:api` và đổi chỗ gọi sang `client` thường.
 */

/** Khuôn một phản hồi JSON của openapi-typescript. */
export type JsonResponse<T> = { headers: { [name: string]: unknown }; content: { 'application/json': T } };

/** Phản hồi 200 của `GET /practice/writing/history` (openapi). */
export type WritingHistoryResponse = paths['/practice/writing/history']['get']['responses'][200]['content']['application/json'];

// PENDING API-56 (tiêu đề bài viết tự do): `writing_submission.title` nullable khi `prompt_source = freeform`, tối đa 80 ký
// tự. Có trong body nộp bài, kết quả chấm và từng mục lịch sử; lịch sử thêm `excerpt` (đoạn đầu bài viết) để hiện tên cho
// bài tự do không có tiêu đề. Server cũ bỏ qua trường lạ nên gửi kèm được ngay.
export type WritingSubmitRequestDto = Schemas['WritingSubmitRequest'] & { title?: string | null };
export type WritingSubmissionDto = Schemas['WritingSubmission'] & { title?: string | null };
export type WritingHistoryItemDto = WritingHistoryResponse['items'][number] & { title?: string | null; excerpt?: string | null };
export type WritingHistoryPageDto = Omit<WritingHistoryResponse, 'items'> & { items: WritingHistoryItemDto[] };

// PENDING API-54 (lượt chấm còn lại trong ngày): Bảng 6.8 ghi `GET /practice/writing/prompts` trả "kèm số lượt chấm còn
// lại trong ngày", openapi chỉ trả mảng `WritingBankPrompt`. Phản hồi là mảng nên trường tạm đặt trên từng đề (cùng giá
// trị), không bắt buộc: thiếu thì app chỉ biết hết lượt khi nhận 429.
export type WritingBankPromptDto = Schemas['WritingBankPrompt'] & {
  gradingsLeftToday?: number | null;
  dailyGradingLimit?: number | null;
};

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

// PENDING API-59 (Challenge: đáp án và thông tin từ để chấm tạm trên máy): openapi ghi `ChallengeSession` "Không trả đáp
// án", nhưng Figma 36 báo đúng/sai từng câu và kiến trúc (Hình 4.2) chấm tạm trên máy. Mỗi câu thêm `correctAnswer` và
// `word` (nghĩa, IPA, từ loại, ví dụ) để giải thích. Không bắt buộc: server chưa trả thì app không báo đúng/sai từng câu.
// Server vẫn chấm lại từ đáp án thô (BR-23).
export type ChallengeWordDto = {
  word: string;
  meaning: string;
  ipa?: string | null;
  partOfSpeech?: string | null;
  exampleSentence?: string | null;
  exampleMeaning?: string | null;
};
export type ChallengeItemDto = Schemas['ChallengeSession']['items'][number] & { correctAnswer?: string | null; word?: ChallengeWordDto | null };
export type ChallengeSessionDto = Omit<Schemas['ChallengeSession'], 'items'> & { items: ChallengeItemDto[] };

/** Các endpoint chờ đặc tả; thêm theo từng feature (hiện không có: mọi đường dẫn mobile gọi đều đã có trong openapi). */
export type PendingPaths = Record<never, never>;

/** Mọi đường dẫn mobile được gọi: openapi và DTO tạm. */
export type ContractPaths = paths & PendingPaths;
