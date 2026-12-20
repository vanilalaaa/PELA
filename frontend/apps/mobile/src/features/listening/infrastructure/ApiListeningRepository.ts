import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { ListeningRepository } from '../application/ListeningRepository';
import { toListeningClip, toListeningClipSummaries, toListeningResult, toListeningTopics } from './listeningMappers';

/**
 * Listening qua backend /v1/practice/listening/* (Bảng 6.7; hình dạng theo openapi, gồm tiến độ topic, đáp án, giải thích
 * và lời thoại trong chi tiết bài, API-57).
 */
export function createApiListeningRepository(client: PelaClient): ListeningRepository {
  return {
    listTopics: (level) =>
      call(async () => toListeningTopics(unwrap(await client.GET('/practice/listening/topics', { params: { query: { level } } })))),
    listClips: (topic, level) =>
      call(async () => toListeningClipSummaries(unwrap(await client.GET('/practice/listening/clips', { params: { query: { topic, level } } })))),
    getClip: (clipId) =>
      call(
        async () => toListeningClip(unwrap(await client.GET('/practice/listening/clips/{clipId}', { params: { path: { clipId } } }))),
      ),
    submit: (input) => call(async () => toListeningResult(unwrap(await client.POST('/practice/listening/sessions', { body: input })))),
  };
}
