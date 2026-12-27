import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { learnerStats } from '../../../core/infrastructure/fakeServer/learnerStats';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { createApiProfileRepository } from '../../profile/infrastructure/ApiProfileRepository';
import { testUploadFile } from '../../profile/infrastructure/testUploadFile';
import { registerProfileHandlers } from '../../profile/infrastructure/mock/profileHandlers';
import { createApiGamificationRepository } from './ApiGamificationRepository';
import { registerBadgeHandlers } from './mock/badgeHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const NOW = Date.parse('2026-12-18T03:00:00Z');

async function setup() {
  const server = createFakeServer({ now: () => NOW });
  registerProfileHandlers(server, { learnerLevel: async () => 'A2' });
  registerBadgeHandlers(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { server, repo: createApiGamificationRepository(client), profile: createApiProfileRepository(client, testUploadFile) };
}

describe('ApiGamificationRepository (server giả, huy hiệu)', () => {
  it('28 huy hiệu theo V1: 7 nhóm × 4 cấp, tiến độ không vượt ngưỡng', async () => {
    const { repo } = await setup();
    const badges = await repo.getBadges();
    expect(badges).toHaveLength(28);
    expect(new Set(badges.map((b) => b.category)).size).toBe(7);
    expect(badges.every((b) => b.progress <= b.threshold && (b.earnedAt !== null) === (b.progress === b.threshold))).toBe(true);
  });

  it('streak của sổ chung quyết định huy hiệu Streak: học thêm ngày thì huy hiệu đạt đổi', async () => {
    const { repo, server } = await setup();
    const streak = (await repo.getBadges()).find((b) => b.category === 'streak' && b.tier === 3)!;
    expect(streak.earnedAt).toBeNull();
    expect(streak.progress).toBe((await repo.getStats()).currentStreak);
    learnerStats(server).record(ME, 'lesson', 'l1', 3);
    expect((await repo.getStats()).currentStreak).toBeGreaterThan(streak.progress);
  });

  it('ghim tối đa 3, chỉ huy hiệu đã đạt; hồ sơ phản ánh ngay', async () => {
    const { repo, profile } = await setup();
    const earned = (await repo.getBadges()).filter((b) => b.earnedAt);
    const next = await repo.setDisplayedBadges([earned[0]!.badgeId]);
    expect(next.filter((b) => b.isDisplayed).map((b) => b.badgeId)).toEqual([earned[0]!.badgeId]);
    expect((await profile.getProfile()).displayedBadges.map((b) => b.badgeId)).toEqual([earned[0]!.badgeId]);
    await expect(repo.setDisplayedBadges(earned.slice(0, 4).map((b) => b.badgeId))).rejects.toMatchObject({ status: 422 });
    const locked = (await repo.getBadges()).find((b) => !b.earnedAt)!;
    await expect(repo.setDisplayedBadges([locked.badgeId])).rejects.toMatchObject({ status: 422, code: 'BADGE_NOT_EARNED' });
    expect((await repo.setDisplayedBadges([])).some((b) => b.isDisplayed)).toBe(false);
  });
});
