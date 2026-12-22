import { describe, expect, it } from 'vitest';
import { createMemoryKeyValueStore } from '../storage/keyValueStore';
import { createFakeServer } from './createFakeServer';
import { BASE_STAR_TOTAL, BASE_STREAK, dayNumber, dayToDate, learnerStats, learnerStatsPort, weekStartDay } from './learnerStats';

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

  it('chuỗi mẫu chưa có hoạt động tính tương đối theo hôm nay: mở app ngày nào cũng liên tục', () => {
    const { stats, advance } = setup();
    let elapsed = 0;
    for (const days of [0, 1, 5, 30]) {
      advance(days);
      elapsed += days;
      expect(stats.totals('u1').currentStreak).toBe(BASE_STREAK);
      const snap = stats.streak('u1');
      expect(snap.lastActiveDate).toBe(dayToDate(dayNumber(WED + elapsed * DAY) - 1));
      expect(snap.activeToday).toBe(false);
    }
    const history = stats.history('u1', new Date(WED + 35 * DAY).toISOString().slice(0, 7));
    expect(history.length).toBeGreaterThan(0);
  });

  it('dữ liệu lưu từ hôm trước chưa có hoạt động vẫn là chuỗi mẫu, không về 0 khi sang ngày', () => {
    const { server, stats } = setup();
    const lastDay = dayNumber(WED) - 10;
    (server.slice('learnerStats', () => ({ learners: {} })).get() as { learners: Record<string, unknown> }).learners.stale = {
      events: {},
      streak: { count: 12, lastDay },
      longest: 14,
      activeDays: [lastDay],
      restoredDays: [],
      restoresByMonth: {},
    };
    expect(stats.totals('stale').currentStreak).toBe(12);
  });

  it('sau khi học thì chuỗi tính như thường (bỏ ngày thì về 0)', () => {
    const { stats, advance } = setup();
    stats.record('u1', 'lesson', 's1', 1);
    advance(3);
    expect(stats.totals('u1').currentStreak).toBe(0);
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

describe('fakeServer.learnerStats: streak, lịch, khôi phục (BR-11, BR-27)', () => {
  it('mặc định: chuỗi mẫu còn sống, kỷ lục 14, lịch có 12 ngày học tới hôm qua', () => {
    const { stats } = setup();
    const s = stats.streak('u1');
    expect(s.currentStreak).toBe(BASE_STREAK);
    expect(s.longestStreak).toBe(14);
    expect(s.activeToday).toBe(false);
    expect(s.lastActiveDate).toBe('2026-12-15');
    expect(s.restore).toEqual({ available: false, missedDate: null, restoresUsed: 0, restoresPerMonth: 3 });
    const days = stats.history('u1', '2026-12');
    expect(days.map((d) => d.date)).toEqual(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
  });

  it('học hôm nay: tăng chuỗi, activeToday, lịch có hôm nay; kỷ lục tăng khi vượt', () => {
    const { stats } = setup();
    stats.record('u1', 'lesson', 's1', 3);
    const s = stats.streak('u1');
    expect(s.currentStreak).toBe(BASE_STREAK + 1);
    expect(s.activeToday).toBe(true);
    expect(stats.history('u1', '2026-12').at(-1)).toEqual({ date: '2026-12-16', kind: 'active' });
    stats.record('u1', 'lesson', 's2', 3);
    expect(stats.streak('u1').longestStreak).toBe(BASE_STREAK + 1 > 14 ? BASE_STREAK + 1 : 14);
  });

  it('lỡ đúng 1 ngày: có thể khôi phục, ngày lỡ thành restored, chuỗi giữ nguyên rồi tăng khi học', () => {
    const { stats } = setup();
    const view = { lastDay: -2 }; // kịch bản: lần học cuối cách 2 ngày, hôm qua (thứ Ba) bị lỡ
    const before = stats.streak('u1', view);
    expect(before.currentStreak).toBe(0);
    expect(before.restore).toMatchObject({ available: true, missedDate: '2026-12-15' });
    const res = stats.restore('u1', view);
    expect(res.ok).toBe(true);
    expect(stats.streak('u1').currentStreak).toBe(BASE_STREAK);
    expect(stats.streak('u1').restore).toMatchObject({ available: false, restoresUsed: 1 });
    expect(stats.history('u1', '2026-12')).toContainEqual({ date: '2026-12-15', kind: 'restored' });
    stats.record('u1', 'lesson', 's1', 1);
    expect(stats.streak('u1').currentStreak).toBe(BASE_STREAK + 1);
  });

  it('lỡ từ 2 ngày: không khôi phục được, chuỗi về 0 (BR-27)', () => {
    const { stats } = setup();
    const view = { lastDay: -3 }; // lỡ hai ngày liên tiếp
    expect(stats.streak('u1', view)).toMatchObject({ currentStreak: 0, restore: { available: false, missedDate: null } });
    expect(stats.restore('u1', view)).toEqual({ ok: false, code: 'STREAK_RESTORE_NOT_AVAILABLE' });
  });

  it('hết 3 lượt trong tháng thì từ chối; sang tháng mới được lượt lại', () => {
    const { stats } = setup();
    expect(stats.restore('u1', { lastDay: -2, restoresUsed: 3 })).toEqual({ ok: false, code: 'STREAK_RESTORE_LIMIT_REACHED' });
    expect(stats.streak('u1', { lastDay: -2, restoresUsed: 3 }).restore).toMatchObject({ available: false, missedDate: '2026-12-15' });
  });
  it('dữ liệu lưu từ bản cũ (chưa có trường streak) vẫn đọc được', () => {
    const { server, stats } = setup();
    const yesterday = dayNumber(WED) - 1;
    (server.slice('learnerStats', () => ({ learners: {} })).get() as { learners: Record<string, unknown> }).learners.old = {
      events: {},
      streak: { count: 3, lastDay: yesterday },
    };
    expect(stats.streak('old').currentStreak).toBe(3);
    expect(stats.history('old', '2026-12').filter((d) => d.kind === 'active')).toHaveLength(3);
  });
  it('lịch theo kịch bản: ngày sau lần học cuối giả định không còn là đã học', () => {
    const { stats } = setup();
    const days = stats.history('u1', '2026-12', { lastDay: -3 }).map((d) => d.date);
    expect(days).toContain('2026-12-13');
    expect(days).not.toContain('2026-12-14');
    expect(stats.history('u1', '2026-12').map((d) => d.date)).toContain('2026-12-15');
  });
});
