import { describe, expect, it } from 'vitest';
import { createMemoryKeyValueStore } from '../storage/keyValueStore';
import { createFakeServer } from './createFakeServer';
import { BASE_STAR_TOTAL, BASE_STREAK, dayNumber, learnerStats, learnerStatsPort, weekStartDay } from './learnerStats';

const DAY = 86_400_000;
/** Thứ Tư 16/12/2026 10:00 giờ Việt Nam. */
const WED = Date.parse('2026-12-16T03:00:00Z');

function setup() {
  let now = WED;
  const store = createMemoryKeyValueStore();
  const server = createFakeServer({ store, now: () => now });
  return { store, server, stats: learnerStats(server), advance: (days: number) => (now += days * DAY) };
}

describe('fakeServer.learnerStats', () => {
  it('cộng sao một lần theo (nguồn, id)', () => {
    const { stats } = setup();
    stats.record('u1', 'lesson', 's1', 4);
    stats.record('u1', 'lesson', 's1', 4);
    stats.record('u1', 'listening', 's1', 2);
    expect(stats.totals('u1').starTotal).toBe(BASE_STAR_TOTAL + 6);
    expect(stats.totals('u2').starTotal).toBe(BASE_STAR_TOTAL);
  });

  it('streak: ngày học đầu trong ngày mới tăng 1, bỏ một ngày thì về 0 rồi bắt đầu lại (BR-11)', () => {
    const { stats, advance } = setup();
    expect(stats.totals('u1').currentStreak).toBe(BASE_STREAK);
    stats.record('u1', 'lesson', 's1', 0);
    stats.record('u1', 'writing', 'w1', 3);
    expect(stats.totals('u1').currentStreak).toBe(BASE_STREAK + 1);
    advance(2);
    expect(stats.totals('u1').currentStreak).toBe(0);
    stats.record('u1', 'daily_challenge', 'c1', 5);
    expect(stats.totals('u1').currentStreak).toBe(1);
  });

  it('sao tuần chỉ tính từ thứ Hai (BR-12)', () => {
    const { stats, advance } = setup();
    expect(weekStartDay(dayNumber(WED))).toBe(dayNumber(Date.parse('2026-12-14T03:00:00Z')));
    stats.record('u1', 'lesson', 's1', 4);
    expect(stats.weeklyStars('u1')).toBe(4);
    advance(5); // thứ Hai tuần sau
    expect(stats.weeklyStars('u1')).toBe(0);
    expect(stats.totals('u1').starTotal).toBe(BASE_STAR_TOTAL + 4);
  });

  it('cổng cho mock cũ lưu lại qua lần mở app', async () => {
    const { server, store } = setup();
    await learnerStatsPort(server, () => 'u1').record('lesson', 's1', 5);
    const reopened = createFakeServer({ store, now: () => WED });
    expect((await learnerStatsPort(reopened, () => 'u1').read()).starTotal).toBe(BASE_STAR_TOTAL + 5);
  });
});
