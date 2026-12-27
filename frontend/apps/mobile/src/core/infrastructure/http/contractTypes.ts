import type { Schemas, operations, paths } from '@pela/api-contract';

/**
 * Tên ngắn cho kiểu DTO của openapi (`docs/api/openapi.yaml`, sinh ra `schema.d.ts`) mà mapper và server giả của mobile
 * dùng chung. Chỉ là bí danh, không thêm trường: trường chưa có trong openapi đặt ở `pendingContracts.ts`.
 */

/** Khuôn một phản hồi JSON của openapi-typescript. */
export type JsonResponse<T> = { headers: { [name: string]: unknown }; content: { 'application/json': T } };

/** Phản hồi 200 (JSON) của một operation trong openapi. */
type OkBody<K extends keyof operations> = operations[K]['responses'] extends { 200: { content: { 'application/json': infer B } } } ? B : never;

export type HomeSummaryDto = OkBody<'getHomeSummary'>;
export type LessonDto = OkBody<'getLesson'>;
export type LessonCompleteDto = OkBody<'completeLesson'>;
/** Câu hỏi của Lesson, kèm `wordInfo` (API-62). */
export type LessonQuestionDto = NonNullable<LessonDto['items'][number]['question']>;

/** Final Test: `passPercent` (API-50) và `audioUrl` câu nghe (API-63) đã có trong openapi. */
export type RoadmapTopicDto = Schemas['RoadmapTopic'];
export type RoadmapDto = OkBody<'getRoadmap'>;
export type FinalTestAttemptsDto = OkBody<'listFinalTestAttempts'>;
export type FinalTestPaperDto = OkBody<'startFinalTest'>;
export type FinalTestQuestionDto = FinalTestPaperDto['questions'][number];

/** Writing: `title` và `excerpt` (API-56) đã có trong openapi. */
export type WritingSubmitRequestDto = Schemas['WritingSubmitRequest'];
export type WritingSubmissionDto = Schemas['WritingSubmission'];
export type WritingHistoryPageDto = paths['/practice/writing/history']['get']['responses'][200]['content']['application/json'];
export type WritingHistoryItemDto = WritingHistoryPageDto['items'][number];
