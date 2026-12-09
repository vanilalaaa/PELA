import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import { pending } from '../../../core/infrastructure/http/pendingContracts';
import type { WritingRepository } from '../application';
import { toWritingHistoryPage } from './writingMappers';

/** Writing qua backend /v1/practice/writing/* (Bảng 6.8; DTO theo openapi, lịch sử theo DTO tạm API-53). */
export function createApiWritingRepository(client: PelaClient): WritingRepository {
  const pendingClient = pending(client);
  return {
    listPrompts: (topic, limit) =>
      call(async () => unwrap(await client.GET('/practice/writing/prompts', { params: { query: { topic, limit } } }))),
    generatePrompt: (body) => call(async () => unwrap(await client.POST('/practice/writing/prompts/generate', { body }))),
    submit: (body) => call(async () => unwrap(await client.POST('/practice/writing/submissions', { body }))),
    getSubmission: (submissionId) =>
      call(async () =>
        unwrap(await client.GET('/practice/writing/submissions/{submissionId}', { params: { path: { submissionId } } })),
      ),
    getHistory: (query = {}) =>
      call(async () =>
        toWritingHistoryPage(unwrap(await pendingClient.GET('/practice/writing/history', { params: { query } }))),
      ),
    addVocabSuggestion: (suggestionId) =>
      call(async () =>
        unwrap(
          await client.POST('/practice/writing/vocab-suggestions/{suggestionId}/add', { params: { path: { suggestionId } } }),
        ),
      ),
  };
}
