import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { WritingSubmitRequestDto } from '../../../core/infrastructure/http/contractTypes';
import { type WritingBankPromptDto } from '../../../core/infrastructure/http/pendingContracts';
import type { WritingRepository } from '../application';
import { toWritingHistoryPage, toWritingPromptList, toWritingTopics } from './writingMappers';

/**
 * Writing qua backend /v1/practice/writing/* (openapi). Trường tạm: lượt chấm còn lại trên danh sách đề (API-54). Chủ đề
 * lấy từ `GET /practice/writing/topics` (API-55).
 */
export function createApiWritingRepository(client: PelaClient): WritingRepository {
  return {
    listTopics: () => call(async () => toWritingTopics(unwrap(await client.GET('/practice/writing/topics')))),
    listPrompts: (topic, limit) =>
      call(async () =>
        toWritingPromptList(unwrap(await client.GET('/practice/writing/prompts', { params: { query: { topic, limit } } })) as WritingBankPromptDto[]),
      ),
    generatePrompt: (body) => call(async () => unwrap(await client.POST('/practice/writing/prompts/generate', { body }))),
    // Bài tự do gửi kèm `title` (API-56, tối đa 100 ký tự).
    submit: (body: WritingSubmitRequestDto) => call(async () => unwrap(await client.POST('/practice/writing/submissions', { body }))),
    getSubmission: (submissionId) =>
      call(
        async () =>
          unwrap(await client.GET('/practice/writing/submissions/{submissionId}', { params: { path: { submissionId } } })),
      ),
    getHistory: (query = {}) =>
      call(async () =>
        toWritingHistoryPage(unwrap(await client.GET('/practice/writing/history', { params: { query } }))),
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
