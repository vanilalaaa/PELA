import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { createApiStreakRepository } from '../ApiStreakRepository';
import { STREAK_SCENARIOS, registerStreakHandlers } from './streakHandlers';

const ME = '6f1c2a3b-0000-4000-8000-000000000001';

async function setup() {
  const server = createFakeServer({ now: () => Date.parse('2026-12-16T03:00:00Z') });
  registerStreakHandlers(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { server, repo: createApiStreakRepository(client) };
}

describe('server giả Streak', () => {
  it('đọc streak khớp sổ chung: học một phiên thì chuỗi và lịch đổi theo', async () => {
    const { server, repo } = await setup();
    expect((await repo.getStreak()).activeToday).toBe(false);
    learnerStats(server).record(ME, 'lesson', 's1', 4);
    const after = await repo.getStreak();
    expect(after).toMatchObject({ currentStreak: 13, activeToday: true });
    expect((await repo.getHistory('2026-12')).days.at(-1)).toEqual({ date: '2026-12-16', kind: 'active' });
  });

  it('lịch tháng mặc định là tháng hiện tại; tháng sai định dạng 422', async () => {
    const { repo } = await setup();
    expect((await repo.getHistory()).month).toBe('2026-12');
    await expect(repo.getHistory('2026-13')).rejects.toMatchObject({ status: 422 });
  });

  it('kịch bản lost: chuỗi 0, không khôi phục; khôi phục trả 409 NOT_AVAILABLE', async () => {
    const { server, repo } = await setup();
    server.setScenario(STREAK_SCENARIOS.lost, true);
    expect(await repo.getStreak()).toMatchObject({ currentStreak: 0, restore: { available: false, missedDate: null } });
    await expect(repo.restoreStreak()).rejects.toMatchObject({ status: 409, code: 'STREAK_RESTORE_NOT_AVAILABLE' });
  });

  it('kịch bản restoreAvailable: khôi phục được, lượt tháng tăng', async () => {
    const { server, repo } = await setup();
    server.setScenario(STREAK_SCENARIOS.restoreAvailable, true);
    expect((await repo.getStreak()).restore).toMatchObject({ available: true, missedDate: '2026-12-15', restoresUsed: 1 });
    expect(await repo.restoreStreak()).toMatchObject({ currentStreak: 12 });
    // Kịch bản còn bật: đã khôi phục thì trả trạng thái thật, không còn "lỡ một ngày" (màn không lặp lời mời).
    expect(await repo.getStreak()).toMatchObject({ currentStreak: 12, restore: { available: false, missedDate: null, restoresUsed: 2 } });
    // Tắt kịch bản: trạng thái thật còn lại là chuỗi được giữ, đã dùng 2 lượt, ngày lỡ thành restored.
    server.setScenario(STREAK_SCENARIOS.restoreAvailable, false);
    expect(await repo.getStreak()).toMatchObject({ currentStreak: 12, restore: { available: false, restoresUsed: 2 } });
    expect((await repo.getHistory('2026-12')).days).toContainEqual({ date: '2026-12-15', kind: 'restored' });
  });

  it('kịch bản restoreExhausted: hết lượt, khôi phục trả 409 LIMIT_REACHED', async () => {
    const { server, repo } = await setup();
    server.setScenario(STREAK_SCENARIOS.restoreExhausted, true);
    expect((await repo.getStreak()).restore).toMatchObject({ available: false, missedDate: '2026-12-15', restoresUsed: 3 });
    await expect(repo.restoreStreak()).rejects.toMatchObject({ status: 409, code: 'STREAK_RESTORE_LIMIT_REACHED' });
  });

  it('kịch bản restoreFailed: 500', async () => {
    const { server, repo } = await setup();
    server.setScenario(STREAK_SCENARIOS.restoreAvailable, true);
    server.setScenario(STREAK_SCENARIOS.restoreFailed, true);
    await expect(repo.restoreStreak()).rejects.toMatchObject({ status: 500 });
  });
});
