import leaderboardFixture from '@pela/fixtures/mock/leaderboard.json';
import socialFixture from '@pela/fixtures/mock/social.json';
import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import type { Schemas } from '@pela/api-contract';
import { toCefrLevel } from '../../../../core/infrastructure/http/cefrMapper';
import { dayNumber, learnerStats, weekStartDay } from '../../../../core/infrastructure/fakeServer/learnerStats';

/**
 * `/leaderboard` của server giả: bạn bè đã chấp nhận + mình, hoặc toàn cầu (Top 100). Sao của mình lấy từ sổ chung,
 * của người khác từ fixture. Người bị đình chỉ, chờ xoá hoặc chặn nhau không xuất hiện (BR-31, SAF-2).
 */

export const LEADERBOARD_SCENARIOS = {
  empty: 'leaderboard.empty',
  noFriends: 'leaderboard.noFriends',
  outsideTop: 'leaderboard.outsideTop',
} as const;

type Entry = Schemas['LeaderboardEntry'];
type LeaderboardDto = Schemas['Leaderboard'];

export interface LeaderboardSources {
  /** Id bạn bè hiện tại (đã bỏ người chặn). */
  friendIds(): Promise<string[]>;
  myName(): Promise<string>;
  /** Bậc học hiện tại của mình (CEFR). */
  myCefrLevel(): Promise<string | null>;
}

const TOP = 100;
const directory = socialFixture.users;
const hidden = new Set(socialFixture.initial.blockedMe.concat(socialFixture.initial.blocked));
const stars = leaderboardFixture.stars as Record<string, { weekly: number; allTime: number }>;

/** Xếp theo sao giảm dần; bằng sao thì cùng hạng. */
function ranked(rows: Omit<Entry, 'rank'>[]): Entry[] {
  const sorted = [...rows].sort((a, b) => b.starTotal - a.starTotal || a.fullName.localeCompare(b.fullName));
  return sorted.map((r) => ({ ...r, rank: 1 + sorted.filter((o) => o.starTotal > r.starTotal).length }));
}

export function registerLeaderboardHandlers(server: FakeServer, sources: LeaderboardSources): void {
  const stats = learnerStats(server);

  server.on('GET /leaderboard', async (req) => {
    const scope = req.query.get('scope') ?? 'friends';
    const period = req.query.get('period') ?? 'weekly';
    if ((scope !== 'friends' && scope !== 'global') || (period !== 'weekly' && period !== 'all_time')) {
      return fail(422, 'VALIDATION_FAILED');
    }
    const userId = req.userId!;
    const key = period === 'weekly' ? 'weekly' : 'allTime';
    const mine = period === 'weekly' ? stats.weeklyStars(userId) : stats.totals(userId).starTotal;
    const me: Omit<Entry, 'rank'> = {
      userId,
      fullName: await sources.myName(),
      avatarUrl: null,
      starTotal: mine,
      featuredBadges: [],
      cefrLevel: toCefrLevel(await sources.myCefrLevel()),
      isMe: true,
    };
    const person = (u: (typeof directory)[number]): Omit<Entry, 'rank'> => ({
      userId: u.userId,
      fullName: u.fullName,
      username: u.username,
      avatarUrl: u.avatarUrl,
      starTotal: stars[u.userId]?.[key] ?? 0,
      featuredBadges: [],
      cefrLevel: toCefrLevel(u.cefrLevel),
      isMe: false,
    });
    const active = directory.filter((u) => u.status === 'active' && u.userId !== socialFixture.selfUserId && !hidden.has(u.userId));

    let rows: Omit<Entry, 'rank'>[];
    if (scope === 'friends') {
      const friends = new Set(server.isScenario(LEADERBOARD_SCENARIOS.noFriends) ? [] : await sources.friendIds());
      rows = [...directory.filter((u) => u.status === 'active' && friends.has(u.userId)).map(person), me];
    } else {
      const others = leaderboardFixture.others.map((o) => ({
        userId: o.userId,
        fullName: o.fullName,
        avatarUrl: null,
        starTotal: o[key],
        featuredBadges: [],
        cefrLevel: toCefrLevel(o.cefrLevel),
        isMe: false,
      }));
      rows = [...active.map(person), ...others, ...(mine > 0 ? [me] : [])];
    }

    let entries = ranked(rows);
    let myEntry = entries.find((e) => e.isMe) ?? null;
    if (scope === 'global') {
      entries = entries.slice(0, TOP);
      if (server.isScenario(LEADERBOARD_SCENARIOS.outsideTop)) {
        entries = entries.filter((e) => !e.isMe);
        myEntry = { ...me, rank: 152 };
      }
    }
    if (server.isScenario(LEADERBOARD_SCENARIOS.empty) || server.isScenario('empty')) {
      entries = [];
      myEntry = null;
    }
    const body: LeaderboardDto = {
      scope,
      period,
      periodStart: period === 'weekly' ? new Date(weekStartDay(dayNumber(server.now())) * 86_400_000).toISOString().slice(0, 10) : '1970-01-01',
      computedAt: new Date(server.now()).toISOString(),
      entries,
      me: myEntry,
    };
    return reply(200, body);
  });

  for (const [id, description] of [
    [LEADERBOARD_SCENARIOS.empty, 'Xếp hạng: chưa có dữ liệu'],
    [LEADERBOARD_SCENARIOS.noFriends, 'Xếp hạng: chưa có bạn bè'],
    [LEADERBOARD_SCENARIOS.outsideTop, 'Xếp hạng toàn cầu: mình ngoài Top 100'],
  ] as const) {
    server.defineScenario({ id, description });
  }
}
