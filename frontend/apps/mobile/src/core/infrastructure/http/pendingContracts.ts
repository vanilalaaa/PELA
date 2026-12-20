import type { Schemas, operations, paths } from '@pela/api-contract';

/**
 * DTO TẠM của mobile cho endpoint có trong docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md (Bảng 6.3–6.12)
 * nhưng chưa có trong `docs/api/openapi.yaml`. Viết theo quy ước của openapi (camelCase, lỗi chung `Error`,
 * danh sách `{items, …}`); mỗi mục ghi `// PENDING API-xx` (docs/api-requests.md).
 * Khi openapi có endpoint: xóa mục ở đây, chạy `pnpm gen:api` và đổi chỗ gọi sang `client` thường.
 */

/** Khuôn một phản hồi JSON của openapi-typescript. */
export type JsonResponse<T> = { headers: { [name: string]: unknown }; content: { 'application/json': T } };

/** Phản hồi 200 (JSON) của một operation trong openapi. */
type OkBody<K extends keyof operations> = operations[K]['responses'] extends { 200: { content: { 'application/json': infer B } } } ? B : never;

export type HomeSummaryDto = OkBody<'getHomeSummary'>;
export type LessonDto = OkBody<'getLesson'>;
export type LessonCompleteDto = OkBody<'completeLesson'>;
export type FinalTestStartDto = OkBody<'startFinalTest'>;
export type FinalTestAttemptsDto = OkBody<'listFinalTestAttempts'>;

// PENDING API-50 (ngưỡng đạt Final Test): `passPercent` (final_test.pass_percent, MNT-3) trong `finalTest` của Topic và
// trong danh sách lượt thi. Không bắt buộc: thiếu thì app dùng 80 (BR-20).
export type RoadmapTopicDto = Omit<Schemas['RoadmapTopic'], 'finalTest'> & {
  finalTest: Schemas['RoadmapTopic']['finalTest'] & { passPercent?: number | null };
};
export type RoadmapDto = Omit<OkBody<'getRoadmap'>, 'topics'> & { topics: RoadmapTopicDto[] };
export type FinalTestAttemptsPendingDto = FinalTestAttemptsDto & { passPercent?: number | null };

// PENDING API-62 (giải thích câu hỏi Bài học): `explanation` tiếng Việt, được null. Không bắt buộc: thiếu thì không hiện
// dòng "Giải thích".
export type LessonQuestionDto = NonNullable<LessonDto['items'][number]['question']> & { explanation?: string | null };

// PENDING API-63 (audio câu nghe của Final Test): `audioUrl` cho câu `listen_choose`. Không bắt buộc: thiếu thì câu nghe
// không phát được.
export type FinalTestQuestionDto = FinalTestStartDto['questions'][number] & { audioUrl?: string | null };
export type FinalTestPaperDto = Omit<FinalTestStartDto, 'questions'> & { questions: FinalTestQuestionDto[] };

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

// PENDING API-61 (Xếp hạng: bậc học hiện tại của từng người): `LeaderboardEntry` trong openapi chưa có cấp CEFR. Bảng xếp hạng
// hiện bậc học hiện tại (tên bậc như Hồ sơ) thay cho huy hiệu nổi bật, nên mỗi dòng cần `cefrLevel` (A1..C2, cùng giá trị với
// `UserCard.cefrLevel`). Không bắt buộc: thiếu thì dòng đó không hiện chip bậc.
export type LeaderboardEntryDto = Schemas['LeaderboardEntry'] & { cefrLevel?: string | null };
export type LeaderboardDto = Omit<Schemas['Leaderboard'], 'entries' | 'me'> & { entries: LeaderboardEntryDto[]; me?: LeaderboardEntryDto | null };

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
