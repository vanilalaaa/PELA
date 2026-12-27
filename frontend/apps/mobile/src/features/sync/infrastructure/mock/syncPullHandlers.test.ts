import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { learningModel } from '../../../../core/infrastructure/fakeServer/learningModel';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import type { CefrLevel } from '../../../../domain/types';
import { SYNC_TABLES, type SyncPullPage } from '../../application/syncPullTypes';
import { createApiSyncPullSource } from '../ApiSyncPullSource';
import { levelModel } from '../../../../core/infrastructure/fakeServer/levelModel';
import { registerOnboardingHandlers } from '../../../onboarding/infrastructure/mock/onboardingHandlers';
import { MOCK_SYNC_CONFIG, mockSyncConfigFor, registerSyncPullHandlers } from './syncPullHandlers';

const ME = '6f1c2a3b-0000-4000-8000-000000000001';
const OTHER = '6f1c2a3b-0000-4000-8000-000000000002';

async function setup(initialLevel: CefrLevel | null = 'A1') {
  const server = createFakeServer({ now: () => Date.parse('2026-12-24T03:00:00Z') });
  const model = learningModel(server);
  let level = initialLevel;
  let config = MOCK_SYNC_CONFIG;
  registerSyncPullHandlers(server, { model, learnerLevel: () => level, config: () => config });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return {
    server,
    model,
    tokenStore,
    source: createApiSyncPullSource(client),
    setLevel: (next: CefrLevel | null) => (level = next),
    setConfig: (next: typeof config) => (config = next),
  };
}

const count = (page: SyncPullPage) => SYNC_TABLES.reduce((n, t) => n + page.changes[t].updated.length + page.changes[t].deleted.length, 0);

async function pullAll(source: ReturnType<typeof createApiSyncPullSource>, since: string | null, limit?: number) {
  const pages: SyncPullPage[] = [];
  let cursor = since;
  for (;;) {
    const page = await source.pull(cursor, limit);
    pages.push(page);
    cursor = page.cursor;
    if (!page.hasMore) return { pages, cursor };
  }
}

describe('server giả GET /sync/pull', () => {
  it('lần đầu: đủ 11 bảng, mọi bản ghi trong updated, created rỗng, có config, reset false', async () => {
    const { source } = await setup();
    const page = await source.pull(null);
    expect(Object.keys(page.changes).sort()).toEqual([...SYNC_TABLES].sort());
    for (const t of SYNC_TABLES) expect(page.changes[t].created).toEqual([]);
    expect(page.changes.topic.updated.length).toBeGreaterThan(0);
    expect(page.changes.lesson.updated.length).toBeGreaterThan(0);
    expect(page.changes.vocabulary.updated.length).toBeGreaterThan(0);
    expect(page.changes.streak.updated).toEqual([expect.objectContaining({ id: ME })]);
    expect(page.changes.lessonVocab.updated[0]!.id).toBe(`${page.changes.lessonVocab.updated[0]!.lessonId}:${page.changes.lessonVocab.updated[0]!.vocabId}`);
    expect(page).toMatchObject({ reset: false, hasMore: false, config: MOCK_SYNC_CONFIG });
    expect(page.changes.topic.updated.every((t) => t.cefrLevel === 'A1')).toBe(true);
  });

  it('id không trùng trong một bảng (từ dùng ở nhiều Lesson chỉ gửi một lần)', async () => {
    const { source } = await setup();
    const page = await source.pull(null);
    for (const t of SYNC_TABLES) {
      const ids = page.changes[t].updated.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('phân trang theo limit: các trang ghép lại bằng một lần kéo toàn bộ; config chỉ ở trang đầu', async () => {
    const { source } = await setup();
    const full = count(await source.pull(null));
    const again = await setup();
    const { pages } = await pullAll(again.source, null, 7);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.slice(0, -1).every((p) => p.hasMore && count(p) === 7)).toBe(true);
    expect(pages.reduce((n, p) => n + count(p), 0)).toBe(full);
    expect(pages[0]!.config).not.toBeNull();
    expect(pages.slice(1).every((p) => p.config === null && !p.reset)).toBe(true);
  });

  it('kéo tiếp khi không đổi gì: không có thay đổi, config null', async () => {
    const { source } = await setup();
    const first = await source.pull(null);
    const next = await source.pull(first.cursor);
    expect(count(next)).toBe(0);
    expect(next).toMatchObject({ reset: false, hasMore: false, config: null });
  });

  it('học xong một Lesson: kéo tiếp chỉ trả tiến độ đổi', async () => {
    const { source, model } = await setup();
    const first = await source.pull(null);
    const lessonId = first.changes.lesson.updated[0]!.id;
    model.write(ME).lessons[lessonId] = { stars: 4, correct: 9, total: 10 };
    model.save();
    const next = await source.pull(first.cursor);
    expect(next.changes.lessonProgress.updated).toEqual([expect.objectContaining({ id: lessonId, status: 'completed', starsEarned: 4 })]);
    expect(next.changes.lesson.updated).toEqual([]);
    expect(next.changes.vocabulary.updated).toEqual([]);
  });

  it('cursor lạ hoặc của người khác: kéo toàn bộ với reset true và có config', async () => {
    const { source, server, tokenStore } = await setup();
    const unknown = await source.pull('khong-phai-cursor');
    expect(unknown).toMatchObject({ reset: true, config: MOCK_SYNC_CONFIG });
    expect(unknown.changes.topic.updated.length).toBeGreaterThan(0);
    await tokenStore.set(server.sessions.issue(OTHER));
    const foreign = await source.pull(unknown.cursor);
    expect(foreign.reset).toBe(true);
    expect(foreign.changes.streak.updated).toEqual([expect.objectContaining({ id: OTHER })]);
  });

  it('đổi cấp: reset, nội dung cấp mới; nội dung cấp cũ không gửi deleted vì máy đã xóa bảng', async () => {
    const { source, setLevel } = await setup('A1');
    const first = await source.pull(null);
    setLevel('A2');
    const next = await source.pull(first.cursor);
    expect(next.reset).toBe(true);
    expect(next.changes.topic.updated.every((t) => t.cefrLevel === 'A2')).toBe(true);
    for (const t of SYNC_TABLES) expect(next.changes[t].deleted).toEqual([]);
  });

  it('bản ghi ra khỏi phạm vi nằm trong deleted (tombstone)', async () => {
    const { source, server } = await setup();
    const first = await source.pull(null);
    // Giả lập cursor đã gửi một Topic nay không còn: chèn khóa lạ vào trạng thái đã gửi.
    const slice = server.slice<{ seq: number; cursors: Record<string, { sent: Record<string, string> }> }>('syncPull', () => ({ seq: 0, cursors: {} }));
    const s = slice.get();
    s.cursors[first.cursor]!.sent['topic:gone-topic'] = 'x';
    slice.set(s);
    const next = await source.pull(first.cursor);
    expect(next.changes.topic.deleted).toEqual(['gone-topic']);
    expect(next.changes.topic.updated).toEqual([]);
  });

  it('config đổi version: kéo tiếp có config mới', async () => {
    const { source, setConfig } = await setup();
    const first = await source.pull(null);
    setConfig({ ...MOCK_SYNC_CONFIG, version: 'mock-2' });
    expect((await source.pull(first.cursor)).config?.version).toBe('mock-2');
  });

  it('chưa có cấp: 409 ONBOARDING_INCOMPLETE; limit ngoài 1–1000: 422', async () => {
    const { source, setLevel } = await setup();
    await expect(source.pull(null, 0)).rejects.toMatchObject({ status: 422, code: 'VALIDATION_FAILED' });
    await expect(source.pull(null, 1001)).rejects.toMatchObject({ status: 422 });
    setLevel(null);
    await expect(source.pull(null)).rejects.toMatchObject({ status: 409, code: 'ONBOARDING_INCOMPLETE' });
  });
});

describe('config theo learner giả (API-88)', () => {
  it('mục tiêu phút học lấy từ khảo sát onboarding; version đổi khi mục tiêu đổi', async () => {
    const server = createFakeServer({ now: () => Date.parse('2026-12-24T03:00:00Z') });
    const model = learningModel(server);
    const levels = levelModel(server, model);
    registerOnboardingHandlers(server, levels);
    registerSyncPullHandlers(server, { model, learnerLevel: () => 'A1', config: () => mockSyncConfigFor(levels.state().dailyGoalMinutes ?? null) });
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    await tokenStore.set(server.sessions.issue(ME));
    const source = createApiSyncPullSource(client);

    const before = await source.pull(null);
    expect(before.config?.values.dailyGoalMinutes).toBeNull();
    expect(before.config?.values.weakErrorCount).toBe(2);

    const survey = await client.POST('/onboarding/survey', {
      body: { occupation: 'working', learningGoals: ['work'], interests: [], dailyGoalMinutes: 20, selfAssessedLevel: null },
    });
    expect(survey.response.status).toBe(200);
    const after = await source.pull(before.cursor);
    expect(after.config?.values.dailyGoalMinutes).toBe(20);
    expect(after.config?.version).not.toBe(before.config?.version);
    // Không đổi gì nữa thì không gửi lại config.
    expect((await source.pull(after.cursor)).config).toBeNull();
  });

  it('mockSyncConfigFor: mỗi mục tiêu một version, giữ nguyên các giá trị khác', () => {
    const versions = new Set([5, 10, 20, 30, null].map((g) => mockSyncConfigFor(g).version));
    expect(versions.size).toBe(5);
    expect(mockSyncConfigFor(10).values).toEqual({ ...MOCK_SYNC_CONFIG.values, dailyGoalMinutes: 10 });
  });
});
