import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../core/infrastructure/fakeServer';
import { learningModel } from '../core/infrastructure/fakeServer/learningModel';
import { registerLeaderboardHandlers } from '../features/gamification/infrastructure/mock/leaderboardHandlers';
import { registerListeningHandlers } from '../features/listening/infrastructure/mock/listeningHandlers';
import { registerRoadmapHandlers } from '../features/roadmap/infrastructure/mock/roadmapHandlers';
import { registerSettingsHandlers } from '../features/settings/infrastructure/mock/settingsHandlers';
import { registerSocialHandlers } from '../features/social/infrastructure/mock/socialHandlers';
import { registerStreakHandlers } from '../features/streak/infrastructure/mock/streakHandlers';
import { registerWritingHandlers } from '../features/writing/infrastructure/mock/writingHandlers';

/**
 * Tham số query của server giả theo hành vi backend thật (D1, `GlobalExceptionHandler` của Spring): tên lạ bị bỏ qua;
 * thiếu tham số bắt buộc hoặc sai kiểu (số, enum Java) → 400 BAD_REQUEST; đúng kiểu nhưng sai luật → 422 VALIDATION_FAILED.
 */
async function setup() {
  const server = createFakeServer({ now: () => Date.parse('2026-12-10T01:00:00Z') });
  registerRoadmapHandlers(server, { learnerLevel: () => 'A2', model: learningModel(server) });
  registerSettingsHandlers(server);
  registerListeningHandlers(server);
  registerSocialHandlers(server);
  registerStreakHandlers(server);
  registerWritingHandlers(server, { learnerLevel: () => 'A2' });
  registerLeaderboardHandlers(server, { myCefrLevel: async () => 'A2' });
  const { accessToken } = server.sessions.issue('de5e0000-0000-4000-8000-000000000001');
  const get = async (path: string) => {
    const res = await server.fetch(new Request(`${server.baseUrl}${path}`, { headers: { Authorization: `Bearer ${accessToken}` } }));
    const body = (await res.json()) as { error?: { code: string; details: unknown } } & Record<string, unknown>;
    return { status: res.status, code: body.error?.code ?? null, details: body.error?.details ?? null, body };
  };
  return { get };
}

describe('server giả: tham số query như backend', () => {
  it('tên tham số lạ bị bỏ qua', async () => {
    const { get } = await setup();
    expect((await get('/roadmap?foo=1')).status).toBe(200);
    expect((await get('/notifications?unknown=x&page=1')).status).toBe(200);
    expect((await get('/practice/writing/history?sort=whatever')).status).toBe(200);
  });

  it('thiếu tham số bắt buộc → 400 BAD_REQUEST không details', async () => {
    const { get } = await setup();
    for (const path of ['/practice/listening/topics', '/practice/listening/clips?level=A2', '/practice/listening/clips?topic=Travel', '/practice/writing/prompts']) {
      expect(await get(path), path).toMatchObject({ status: 400, code: 'BAD_REQUEST', details: null });
    }
  });

  it('sai kiểu: số không đọc được, enum Java → 400 BAD_REQUEST kèm field', async () => {
    const { get } = await setup();
    expect(await get('/notifications?limit=abc')).toMatchObject({ status: 400, code: 'BAD_REQUEST', details: { field: 'limit' } });
    expect(await get('/practice/writing/history?page=1.5')).toMatchObject({ status: 400, details: { field: 'page' } });
    expect(await get('/practice/writing/prompts?topic=Travel&limit=x')).toMatchObject({ status: 400, details: { field: 'limit' } });
    expect(await get('/roadmap?level=Z9')).toMatchObject({ status: 400, code: 'BAD_REQUEST', details: { field: 'level' } });
  });

  it('đúng kiểu nhưng sai luật → 422 VALIDATION_FAILED', async () => {
    const { get } = await setup();
    expect(await get('/notifications?page=0')).toMatchObject({ status: 422, code: 'VALIDATION_FAILED' });
    expect(await get('/notifications?limit=101')).toMatchObject({ status: 422, code: 'VALIDATION_FAILED' });
    expect(await get('/practice/writing/history?limit=0')).toMatchObject({ status: 422 });
    expect(await get('/practice/listening/topics?level=Z9')).toMatchObject({ status: 422, code: 'VALIDATION_FAILED', details: null });
    expect(await get('/practice/listening/clips?topic=%20&level=A2')).toMatchObject({ status: 422, details: null });
    expect(await get(`/practice/writing/prompts?topic=${'t'.repeat(101)}`)).toMatchObject({ status: 422, details: null });
    expect(await get('/streak/history?month=2026-13')).toMatchObject({ status: 422 });
    expect(await get('/friends/search?q=a')).toMatchObject({ status: 422 });
    expect(await get('/leaderboard?scope=class')).toMatchObject({ status: 422, code: 'VALIDATION_FAILED', details: null });
    expect(await get('/leaderboard?period=monthly')).toMatchObject({ status: 422, details: null });
  });

  it('backend nới hơn openapi: cấp chữ thường, limit của đề Writing bị chặn vào 1..20, lang lạ dùng tiếng Việt', async () => {
    const { get } = await setup();
    expect((await get('/practice/listening/topics?level=a2')).status).toBe(200);
    const prompts = await get('/practice/writing/prompts?topic=Travel&limit=99');
    expect(prompts.status).toBe(200);
    expect((await get('/practice/writing/prompts?topic=Travel&limit=0')).status).toBe(200);
    for (const path of ['/settings/help?lang=fr', '/settings/about?lang=xx']) {
      expect(await get(path), path).toMatchObject({ status: 200, body: { lang: 'vi' } });
    }
    expect(await get('/settings/help?lang=en')).toMatchObject({ status: 200, body: { lang: 'en' } });
  });
});
