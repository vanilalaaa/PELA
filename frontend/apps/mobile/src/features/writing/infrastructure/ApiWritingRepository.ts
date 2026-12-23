import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import {
  type WritingBankPromptDto,
  type WritingHistoryPageDto,
  type WritingSubmissionDto,
  type WritingSubmitRequestDto,
} from '../../../core/infrastructure/http/pendingContracts';
import type { WritingRepository } from '../application';
import { toWritingHistoryPage, toWritingPromptList, toWritingTopics } from './writingMappers';

/**
 * Writing qua backend /v1/practice/writing/* (openapi). Trường tạm: lượt chấm còn lại trên danh sách đề (API-54), tiêu đề
 * bài tự do (API-56). Chủ đề lấy từ `GET /practice/writing/topics` (API-55).
 */
export function createApiWritingRepository(client: PelaClient): WritingRepository {
  return {
    listTopics: () => call(async () => toWritingTopics(unwrap(await client.GET('/practice/writing/topics')))),
    listPrompts: (topic, limit) =>
      call(async () =>
        toWritingPromptList(unwrap(await client.GET('/practice/writing/prompts', { params: { query: { topic, limit } } })) as WritingBankPromptDto[]),
      ),
    generatePrompt: (body) => call(async () => unwrap(await client.POST('/practice/writing/prompts/generate', { body }))),
    // PENDING API-56: body có thể kèm `title` (bài tự do); kết quả chấm có thể kèm `title`.
    submit: (body: WritingSubmitRequestDto) => call(async () => unwrap(await client.POST('/practice/writing/submissions', { body }))),
    getSubmission: (submissionId) =>
      call(
        async () =>
          unwrap(await client.GET('/practice/writing/submissions/{submissionId}', { params: { path: { submissionId } } })) as WritingSubmissionDto,
      ),
    getHistory: (query = {}) =>
      call(async () =>
        toWritingHistoryPage(unwrap(await client.GET('/practice/writing/history', { params: { query } })) as WritingHistoryPageDto),
      ),
    addVocabSuggestion: (suggestionId) =>
      call(async () =>
        unwrap(
          await client.POST('/practice/writing/vocab-suggestions/{suggestionId}/add', { params: { path: { suggestionId } } }),
        ),
      ),
    dismissVocabSuggestion: (suggestionId) =>
      call(async () =>
        unwrap(
          await client.POST('/practice/writing/vocab-suggestions/{suggestionId}/dismiss', { params: { path: { suggestionId } } }),
        ),
      ),
  };
}
