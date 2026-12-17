import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import type { CefrLevel } from '../../../../domain/types';
import { createApiWritingRepository } from '../../../writing/infrastructure/ApiWritingRepository';
import { registerRoadmapHandlers } from './roadmapHandlers';

async function setup(level: CefrLevel | null) {
  const server = createFakeServer({});
  registerRoadmapHandlers(server, { learnerLevel: () => level });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue('de5e0000-0000-4000-8000-000000000001'));
  return { client, writing: createApiWritingRepository(client) };
}

describe('server giả: GET /roadmap tối thiểu (chủ đề cho Writing, API-55)', () => {
  it('cấp hiện tại A2 → Travel, Daily Life, Technology theo thứ tự seed', async () => {
    const { writing } = await setup('A2');
    expect(await writing.listTopics()).toEqual([
      { topicId: '70000000-0000-4000-8000-000000000001', name: 'Travel' },
      { topicId: '70000000-0000-4000-8000-000000000006', name: 'Daily Life' },
      { topicId: '70000000-0000-4000-8000-000000000007', name: 'Technology' },
    ]);
  });

  it('đúng khuôn openapi: level/currentLevel, topic có lessons và finalTest; chọn cấp khác bằng ?level', async () => {
    const { client } = await setup('A2');
    const { data } = await client.GET('/roadmap', { params: { query: { level: 'B1' } } });
    expect(data).toMatchObject({ level: 'B1', currentLevel: 'A2', topics: [{ name: 'Work', lessons: [], finalTest: { status: 'locked' } }] });
  });

  it('chưa xếp lớp → 409 ONBOARDING_INCOMPLETE', async () => {
    const { writing } = await setup(null);
    await expect(writing.listTopics()).rejects.toMatchObject({ status: 409, code: 'ONBOARDING_INCOMPLETE' });
  });
});
