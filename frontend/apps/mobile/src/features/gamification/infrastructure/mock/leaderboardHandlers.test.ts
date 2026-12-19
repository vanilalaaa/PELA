import socialFixture from '@pela/fixtures/mock/social.json';
import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { BASE_STAR_TOTAL, learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { createApiLeaderboardRepository } from '../ApiLeaderboardRepository';
import { LEADERBOARD_SCENARIOS, registerLeaderboardHandlers } from './leaderboardHandlers';

const ME = '6f1c2a3b-0000-4000-8000-000000000001';
const FRIEND = '6f1c2a3b-0000-4000-8000-000000000002';

async function setup() {
  const server = createFakeServer({ now: () => Date.parse('2026-12-18T03:00:00Z') });
  registerLeaderboardHandlers(server, { friendIds: async () => [FRIEND], myName: async () => 'Demo', myCefrLevel: async () => 'A2' });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { server, repo: createApiLeaderboardRepository(client) };
}

describe('server giả Leaderboard', () => {
  it('bạn bè: bạn và mình; sao của mình khớp sổ chung, tuần chỉ tính sao trong tuần', async () => {
    const { server, repo } = await setup();
    learnerStats(server).record(ME, 'lesson', 'l1', 5);
    const weekly = await repo.get('friends', 'weekly');
    expect(weekly.entries).toHaveLength(2);
    expect(weekly.me?.starTotal).toBe(5);
    expect(weekly.periodStart).toBe('2026-12-14');
    expect((await repo.get('friends', 'all_time')).me?.starTotal).toBe(BASE_STAR_TOTAL + 5);
  });

  it('toàn cầu: xếp giảm dần, không có người bị đình chỉ hay chặn', async () => {
    const { repo } = await setup();
    const board = await repo.get('global', 'all_time');
    const totals = board.entries.map((e) => e.starTotal);
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
    expect(board.entries.map((e) => e.fullName)).not.toContain('Phạm Minh Châu');
    expect(board.entries.map((e) => e.fullName)).not.toContain('Vũ Hải Đăng');
  });

  it('username của từng dòng trùng hồ sơ người khác (social.json)', async () => {
    const { server } = await setup();
    const token = server.sessions.issue(ME).accessToken;
    const res = await server.fetch(`${server.baseUrl}/leaderboard?scope=global&period=all_time`, { headers: { Authorization: `Bearer ${token}` } });
    const body = (await res.json()) as { entries: { userId: string; username?: string | null; isMe: boolean }[] };
    const byId = new Map(socialFixture.users.map((u) => [u.userId, u.username]));
    const others = body.entries.filter((e) => !e.isMe);
    expect(others.length).toBeGreaterThan(0);
    for (const e of others) expect(e.username).toBe(byId.get(e.userId));
  });

  it('mỗi dòng có bậc học hiện tại (API-61), kể cả mình', async () => {
    const { repo } = await setup();
    const board = await repo.get('global', 'all_time');
    expect(board.me?.cefrLevel).toBe('A2');
    expect(board.entries.every((e) => e.cefrLevel !== null)).toBe(true);
  });

  it('kịch bản ngoài Top: mình chỉ có ở me', async () => {
    const { server, repo } = await setup();
    server.setScenario(LEADERBOARD_SCENARIOS.outsideTop, true);
    const board = await repo.get('global', 'all_time');
    expect(board.entries.some((e) => e.isMe)).toBe(false);
    expect(board.me?.rank).toBe(152);
  });
});
