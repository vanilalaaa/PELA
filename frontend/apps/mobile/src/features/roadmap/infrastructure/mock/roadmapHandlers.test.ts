import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import type { CefrLevel } from '../../../../domain/types';
import { learningModel } from '../../../../core/infrastructure/fakeServer/learningModel';
import { registerRoadmapHandlers } from './roadmapHandlers';

async function setup(level: CefrLevel | null) {
  const server = createFakeServer({});
  registerRoadmapHandlers(server, { learnerLevel: () => level, model: learningModel(server) });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue('de5e0000-0000-4000-8000-000000000001'));
  return { client };
}

describe('server giả: GET /roadmap', () => {
  it('cấp hiện tại A2 → Travel, Daily Life, Technology theo thứ tự seed', async () => {
    const { client } = await setup('A2');
    const { data } = await client.GET('/roadmap');
    expect(data?.topics.map((t) => [t.topicId, t.name])).toEqual([
      ['70000000-0000-4000-8000-000000000001', 'Travel'],
      ['70000000-0000-4000-8000-000000000006', 'Daily Life'],
      ['70000000-0000-4000-8000-000000000007', 'Technology'],
    ]);
  });

  it('đúng khuôn openapi: level/currentLevel, topic có lessons và finalTest; chọn cấp khác bằng ?level', async () => {
    const { client } = await setup('A2');
    const { data } = await client.GET('/roadmap', { params: { query: { level: 'B1' } } });
    expect(data).toMatchObject({ level: 'B1', currentLevel: 'A2', topics: [{ name: 'Work', status: 'locked', lockReason: 'level_locked', finalTest: { status: 'locked', lockReason: 'level_locked' } }] });
    expect(data?.topics[0]?.lessons).toHaveLength(3);
  });

  it('chưa xếp lớp → 409 ONBOARDING_INCOMPLETE', async () => {
    const { client } = await setup(null);
    const { error, response } = await client.GET('/roadmap');
    expect([response.status, error?.error.code]).toEqual([409, 'ONBOARDING_INCOMPLETE']);
  });
});
