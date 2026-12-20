import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { ChallengeRepository } from '../application/ChallengeRepository';
import { toChallengeResult, toChallengeSession, toPracticeHub } from './challengeMappers';

/** Challenge qua backend /v1/practice/hub, /v1/challenge/* (Bảng 6.6; hình dạng theo openapi).  */
export function createApiChallengeRepository(client: PelaClient): ChallengeRepository {
  return {
    getHub: () => call(async () => toPracticeHub(unwrap(await client.GET('/practice/hub')))),
    getSession: (type) =>
      call(async () =>
        toChallengeSession(unwrap(await client.GET(type === 'weekly' ? '/challenge/weekly' : '/challenge/daily'))),
      ),
    submit: (sessionId, answers) =>
      call(async () =>
        toChallengeResult(
          unwrap(await client.POST('/challenge/{sessionId}/complete', { params: { path: { sessionId } }, body: { answers } })),
        ),
      ),
  };
}
