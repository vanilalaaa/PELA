import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { learningModel } from '../../../core/infrastructure/fakeServer/learningModel';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { pullChanges } from '../application/syncPull';
import { createApiSyncPullSource } from './ApiSyncPullSource';
import { selectLessonsToPrefetch } from '../application/lessonPrefetch';
import { createWatermelonLocalRoadmap, createWatermelonSyncStore } from './WatermelonSyncStore';
import { registerSyncPullHandlers } from './mock/syncPullHandlers';

const ME = '6f1c2a3b-0000-4000-8000-000000000001';

describe('kéo đồng bộ từ server giả vào WatermelonDB', () => {
  it('lần đầu nạp nội dung cấp hiện tại; kéo phân trang cho cùng kết quả; lần sau không đổi gì; học xong Lesson thì tiến độ về máy', async () => {
    const server = createFakeServer({ now: () => Date.parse('2026-12-24T03:00:00Z') });
    const model = learningModel(server);
    registerSyncPullHandlers(server, { model, learnerLevel: () => 'A1' });
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    await tokenStore.set(server.sessions.issue(ME));
    const db = createTestDatabase();
    const deps = { source: createApiSyncPullSource(client), store: createWatermelonSyncStore(async () => db) };
    const counts = async () => Object.fromEntries(await Promise.all(['topic', 'lesson', 'lesson_vocab', 'vocabulary', 'streak'].map(async (t) => [t, await db.get(t).query().fetchCount()])));

    const first = await pullChanges(deps, ME);
    expect(first.wiped).toBe(true);
    const full = await counts();
    expect(full.topic).toBeGreaterThan(0);
    expect(full.vocabulary).toBeGreaterThan(0);
    expect(full.streak).toBe(1);

    // Chọn bài tải sẵn từ dữ liệu vừa kéo: Topic đầu của cấp, bài theo thứ tự.
    const local = await createWatermelonLocalRoadmap(async () => db)(ME);
    expect(local.topics.length).toBe(full.topic);
    const picked = selectLessonsToPrefetch(local);
    const firstTopic = [...local.topics].sort((a, b) => a.orderIndex - b.orderIndex)[0]!.topicId;
    expect(picked.length).toBeGreaterThan(0);
    expect(local.lessons.find((l) => l.lessonId === picked[0])!.topicId).toBe(firstTopic);

    const paged = createTestDatabase();
    const small = { source: { pull: (since: string | null) => deps.source.pull(since, 25) }, store: createWatermelonSyncStore(async () => paged) };
    const server2Pages = await pullChanges(small, ME);
    expect(server2Pages.pages).toBeGreaterThan(1);
    expect(await paged.get('vocabulary').query().fetchCount()).toBe(full.vocabulary);

    expect((await pullChanges(deps, ME)).records).toBe(0);

    const lessonId = (await db.get('lesson').query().fetch())[0]!.id;
    model.write(ME).lessons[lessonId] = { stars: 5, correct: 10, total: 10 };
    const after = await pullChanges(deps, ME);
    expect(after.records).toBeGreaterThan(0);
    const progress = await db.get('lesson_progress').query().fetch();
    expect(progress.map((p) => (p as unknown as { _raw: Record<string, unknown> })._raw)).toContainEqual(expect.objectContaining({ lesson_id: lessonId, stars_earned: 5, user_id: ME }));
    // Bài đã xong không còn được chọn tải sẵn.
    expect(selectLessonsToPrefetch(await createWatermelonLocalRoadmap(async () => db)(ME))).not.toContain(lessonId);
  });
});
