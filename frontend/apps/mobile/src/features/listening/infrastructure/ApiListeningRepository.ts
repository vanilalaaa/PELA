import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { ListeningClipViewDto, ListeningTopicDto } from '../../../core/infrastructure/http/pendingContracts';
import type { ListeningRepository } from '../application/ListeningRepository';
import { toListeningClip, toListeningClipSummaries, toListeningResult, toListeningTopics } from './listeningMappers';

/**
 * Listening qua backend /v1/practice/listening/* (Bảng 6.7; hình dạng theo openapi). Trường tạm API-57: tiến độ topic,
 * đáp án và giải thích trong chi tiết bài (xem pendingContracts.ts).
 */
export function createApiListeningRepository(client: PelaClient): ListeningRepository {
  return {
    listTopics: (level) =>
      call(async () => toListeningTopics(unwrap(await client.GET('/practice/listening/topics', { params: { query: { level } } })) as ListeningTopicDto[])),
    listClips: (topic, level) =>
      call(async () => toListeningClipSummaries(unwrap(await client.GET('/practice/listening/clips', { params: { query: { topic, level } } })))),
    getClip: (clipId) =>
      call(
        async () =>
          toListeningClip(unwrap(await client.GET('/practice/listening/clips/{clipId}', { params: { path: { clipId } } })) as ListeningClipViewDto),
      ),
    submit: (input) => call(async () => toListeningResult(unwrap(await client.POST('/practice/listening/sessions', { body: input })))),
  };
}
