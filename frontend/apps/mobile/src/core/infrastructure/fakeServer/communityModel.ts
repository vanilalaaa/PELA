import community from '@pela/fixtures/mock/community.json';
import type { Schemas } from '@pela/api-contract';
import type { FakeServer } from './createFakeServer';
import { learnerStats, type FakeLearnerStats } from './learnerStats';

/**
 * Mô hình cộng đồng của server giả (UC-04, UC-05, UC-13, UC-26): hồ sơ, tài khoản, bạn bè, chặn, báo cáo, huy hiệu của
 * 8 learner theo seed (`db/seed/R__dev_seed_learners.sql`). Một nguồn duy nhất cho Hồ sơ, Bạn bè, Huy hiệu và Xếp hạng; sao
 * và streak của mình đọc từ sổ chung `learnerStats`. Server thật tự làm các việc này (BR-23); mock chỉ giả hành vi.
 */

export const COMMUNITY_SETTINGS = community.settings;
export const SELF_USER_ID = community.selfUserId;
const SELF_EMAIL = community.email;

type Badge = Schemas['Badge'];
type FeaturedBadge = Schemas['FeaturedBadge'];
type Relation = 'self' | 'none' | 'friend' | 'outgoing' | 'incoming';

export interface DirectoryUser {
  userId: string;
  fullName: string;
  username: string | null;
  cefrLevel: string;
  currentStreak: number;
  status: string;
  featuredBadgeIds: string[];
}

interface FriendRequestRec {
  requestId: string;
  fromUserId: string;
  toUserId: string;
  createdAt: string;
}

export interface ReportRec {
  reportId: string;
  targetId: string;
  reason: string;
  note: string | null;
  createdAt: string;
}

interface SelfState {
  fullName: string | null;
  username: string | null;
  avatarUrl: string | null;
  fullNameChangeableAt: string | null;
  usernameChangeableAt: string | null;
  featured: string[];
  /** Tài khoản đăng nhập bằng Google, chưa có mật khẩu (CO-6). */
  google: boolean;
  deletionScheduledAt: string | null;
}

interface CommunityState {
  self: SelfState;
  friendships: [string, string][];
  requests: FriendRequestRec[];
  blocks: [string, string][];
  reports: ReportRec[];
}

const initial = (): CommunityState => ({
  self: {
    fullName: null,
    username: null,
    avatarUrl: null,
    fullNameChangeableAt: null,
    usernameChangeableAt: null,
    featured: [...community.selfFeaturedBadgeIds],
    google: false,
    deletionScheduledAt: null,
  },
  friendships: community.friendships.map(([a, b]) => [a!, b!]),
  requests: community.requests.map((r) => ({ ...r })),
  blocks: community.blocks.map(([a, b]) => [a!, b!]),
  reports: [],
});

const DAY = 24 * 60 * 60 * 1000;
/** Ngày đạt huy hiệu mẫu (seed không có `user_badge`). */
const EARNED_AT = '2026-10-02T08:00:00Z';

export interface CommunityModel {
  readonly users: DirectoryUser[];
  user(userId: string): DirectoryUser | undefined;
  self(): SelfState;
  /** Họ tên và username hiện tại của mình (đã sửa nếu có). */
  selfName(): string;
  selfUsername(): string | null;
  email(): string;
  /** Số từ đã học của mình (thẻ đã thuộc, user_stats). */
  wordsLearned(): number;
  /** Người dùng mình được thấy: tồn tại, đang hoạt động, không phải mình, không chặn nhau (BR-31, SAF-2). */
  visible(userId: string): boolean;
  relation(userId: string): { relation: Relation; requestId: string | null };
  friendIds(): string[];
  incoming(): FriendRequestRec[];
  outgoing(): FriendRequestRec[];
  isBlockedByMe(userId: string): boolean;
  blockedByMe(): { userId: string; blockedAt: string }[];
  badges(): Badge[];
  featuredOf(userId: string): FeaturedBadge[];
  /** Sửa hồ sơ; trả mã lỗi hoặc null. */
  setFullName(value: string): void;
  setUsername(value: string): void;
  setAvatar(url: string): void;
  setFeatured(ids: string[]): void;
  addFriend(userId: string): void;
  removeFriend(userId: string): void;
  addRequest(toUserId: string): FriendRequestRec;
  dropRequest(requestId: string): void;
  block(userId: string): void;
  unblock(userId: string): void;
  report(rec: ReportRec): void;
  hasOpenReport(targetId: string): boolean;
  reportById(reportId: string): ReportRec | undefined;
  /** Có mật khẩu hay không: tài khoản Google (CO-6) hoặc kịch bản `account.googleOnly` thì không. */
  hasPassword(): boolean;
  setGoogle(on: boolean): void;
  /** Dev UI Kit: về hồ sơ mẫu (tên, username, ảnh, hạn đổi, huy hiệu nổi bật). */
  resetProfile(): void;
  /** Dev UI Kit: về bạn bè, lời mời, chặn và báo cáo mẫu của seed. */
  resetSocial(): void;
  /** Dev UI Kit: về tài khoản mẫu (có mật khẩu, chưa yêu cầu xóa). */
  resetAccount(): void;
  scheduleDeletion(): string;
  commit(): void;
  stats: FakeLearnerStats;
}

export function communityModel(server: FakeServer): CommunityModel {
  const slice = server.slice<CommunityState>('community', initial);
  const stats = learnerStats(server);
  const s = () => slice.get();
  const users = community.users as DirectoryUser[];
  const byId = (id: string) => users.find((u) => u.userId === id);
  const pair = (a: string, b: string) => (x: [string, string]) => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a);

  const model: CommunityModel = {
    users,
    user: byId,
    self: () => s().self,
    selfName: () => s().self.fullName ?? byId(SELF_USER_ID)!.fullName,
    selfUsername: () => s().self.username ?? byId(SELF_USER_ID)!.username,
    email: () => SELF_EMAIL,
    wordsLearned: () => community.selfProgress.words_mastered,
    visible(id) {
      const u = byId(id);
      if (!u || id === SELF_USER_ID || u.status !== 'active') return false;
      return !s().blocks.some((b) => pair(SELF_USER_ID, id)(b));
    },
    relation(id) {
      if (id === SELF_USER_ID) return { relation: 'self', requestId: null };
      if (s().friendships.some(pair(SELF_USER_ID, id))) return { relation: 'friend', requestId: null };
      const out = s().requests.find((r) => r.fromUserId === SELF_USER_ID && r.toUserId === id);
      if (out) return { relation: 'outgoing', requestId: out.requestId };
      const inc = s().requests.find((r) => r.fromUserId === id && r.toUserId === SELF_USER_ID);
      if (inc) return { relation: 'incoming', requestId: inc.requestId };
      return { relation: 'none', requestId: null };
    },
    friendIds: () =>
      s()
        .friendships.filter((f) => f.includes(SELF_USER_ID))
        .map((f) => (f[0] === SELF_USER_ID ? f[1] : f[0]))
        .filter((id) => model.visible(id)),
    incoming: () => s().requests.filter((r) => r.toUserId === SELF_USER_ID && model.visible(r.fromUserId)),
    outgoing: () => s().requests.filter((r) => r.fromUserId === SELF_USER_ID && model.visible(r.toUserId)),
    isBlockedByMe: (id) => s().blocks.some((b) => b[0] === SELF_USER_ID && b[1] === id),
    blockedByMe: () => s().blocks.filter((b) => b[0] === SELF_USER_ID).map((b) => ({ userId: b[1], blockedAt: '2026-12-16T14:00:00Z' })),
    badges() {
      const totals = stats.totals(SELF_USER_ID);
      const metrics: Record<string, number> = {
        ...community.selfProgress,
        current_streak: totals.currentStreak,
        friends_count: model.friendIds().length,
      };
      return community.badges.map((b) => {
        const progress = Math.min(metrics[b.metric] ?? 0, b.threshold);
        const earned = progress >= b.threshold;
        return {
          badgeId: b.badgeId,
          name: b.name,
          description: b.description,
          iconUrl: b.iconUrl,
          category: b.category as Badge['category'],
          tier: b.tier,
          threshold: b.threshold,
          progress,
          earnedAt: earned ? EARNED_AT : null,
          isDisplayed: s().self.featured.includes(b.badgeId),
        };
      });
    },
    featuredOf(userId) {
      const ids = userId === SELF_USER_ID ? s().self.featured : (byId(userId)?.featuredBadgeIds ?? []);
      return ids
        .map((id) => community.badges.find((b) => b.badgeId === id))
        .filter((b): b is (typeof community.badges)[number] => !!b)
        .map((b) => ({ badgeId: b.badgeId, name: b.name, iconUrl: b.iconUrl, category: b.category as FeaturedBadge['category'], tier: b.tier }));
    },
    setFullName(value) {
      s().self.fullName = value;
      s().self.fullNameChangeableAt = new Date(server.now() + COMMUNITY_SETTINGS.fullNameCooldownDays * DAY).toISOString();
    },
    setUsername(value) {
      s().self.username = value;
      s().self.usernameChangeableAt = new Date(server.now() + COMMUNITY_SETTINGS.usernameCooldownDays * DAY).toISOString();
    },
    setAvatar(url) {
      s().self.avatarUrl = url;
    },
    setFeatured(ids) {
      s().self.featured = ids;
    },
    addFriend(userId) {
      if (!s().friendships.some(pair(SELF_USER_ID, userId))) s().friendships.push([SELF_USER_ID, userId]);
    },
    removeFriend(userId) {
      s().friendships = s().friendships.filter((f) => !pair(SELF_USER_ID, userId)(f));
    },
    addRequest(toUserId) {
      const rec = { requestId: server.nextId('d7100000'), fromUserId: SELF_USER_ID, toUserId, createdAt: new Date(server.now()).toISOString() };
      s().requests.push(rec);
      return rec;
    },
    dropRequest(requestId) {
      s().requests = s().requests.filter((r) => r.requestId !== requestId);
    },
    block(userId) {
      model.removeFriend(userId);
      s().requests = s().requests.filter((r) => !(r.fromUserId === userId || r.toUserId === userId));
      if (!model.isBlockedByMe(userId)) s().blocks.push([SELF_USER_ID, userId]);
    },
    unblock(userId) {
      s().blocks = s().blocks.filter((b) => !(b[0] === SELF_USER_ID && b[1] === userId));
    },
    report(rec) {
      s().reports.push(rec);
    },
    reportById: (reportId) => s().reports.find((r) => r.reportId === reportId),
    hasOpenReport: (targetId) => s().reports.some((r) => r.targetId === targetId),
    hasPassword: () => !(s().self.google || server.isScenario('account.googleOnly')),
    setGoogle(on) {
      s().self.google = on;
    },
    resetSocial() {
      const fresh = initial();
      Object.assign(s(), { friendships: fresh.friendships, requests: fresh.requests, blocks: fresh.blocks, reports: fresh.reports });
      slice.set(s());
    },
    resetAccount() {
      s().self.google = false;
      s().self.deletionScheduledAt = null;
      slice.set(s());
    },
    resetProfile() {
      const { google, deletionScheduledAt } = s().self;
      s().self = { ...initial().self, google, deletionScheduledAt };
      slice.set(s());
    },
    scheduleDeletion() {
      const at = new Date(server.now() + COMMUNITY_SETTINGS.deletionRetentionDays * DAY).toISOString();
      s().self.deletionScheduledAt = at;
      return at;
    },
    commit: () => slice.set(s()),
    stats,
  };
  return model;
}
