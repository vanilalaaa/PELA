import profileFixture from '@pela/fixtures/mock/profile.json';
import { clone, fixture, mockCall } from '../../../core/infrastructure/mock';
import { ApiRequestError } from '../../../core/infrastructure/http/ApiRequestError';
import type { LearnerStatsPort } from '../../../core/application/learnerStatsPort';
import { createMemoryKeyValueStore, type KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import { mockCurrentLevel } from '../../level/infrastructure/MockLevelRepository';
import { mockSocialCounts } from '../../social/infrastructure/MockSocialRepository';
import { readMockBadges } from '../../gamification/infrastructure/MockGamificationRepository';
import type { ProfileRepository } from '../application/ProfileRepository';
import { COOLDOWN_ACTIVE, USERNAME_TAKEN, type Profile } from '../application/types';

const data = fixture<Profile>(profileFixture);
const KEY = 'mock.profile';
const DAY = 24 * 60 * 60 * 1000;
/** Username đã có người dùng (mock). */
const TAKEN = ['admin', 'pela', 'linh.tran'];
/** Quy tắc đề xuất cho server (API-13, cần đặc tả): chữ thường, số, dấu chấm, gạch dưới. */
const USERNAME_RULE = /^[a-z0-9._]+$/;

type Overrides = Partial<Pick<Profile, 'fullName' | 'username' | 'avatarUrl' | 'fullNameNextChangeAt' | 'usernameNextChangeAt'>>;

async function readOverrides(store: KeyValueStore): Promise<Overrides> {
  try {
    const raw = await store.get(KEY);
    return raw ? (JSON.parse(raw) as Overrides) : {};
  } catch {
    return {};
  }
}

const GOOGLE_KEY = 'mock.account.google';
/** Chỉ mock: bật để thử tài khoản Google (chưa có mật khẩu, CO-6). */
export const setMockGoogleAccount = (store: KeyValueStore, on: boolean) => (on ? store.set(GOOGLE_KEY, '1') : store.remove(GOOGLE_KEY));
export const readMockGoogleAccount = async (store: KeyValueStore) => (await store.get(GOOGLE_KEY)) === '1';

/** Họ tên đã sửa ở Hồ sơ (UC-04); null = chưa sửa. `/me`, Xếp hạng đọc cùng giá trị này để một tên duy nhất. */
export async function readMockProfileName(store: KeyValueStore): Promise<string | null> {
  return (await readOverrides(store)).fullName ?? null;
}

/** Username đã sửa ở Hồ sơ; null = chưa sửa. `/me` đọc cùng giá trị này. */
export async function readMockProfileUsername(store: KeyValueStore): Promise<string | null> {
  return (await readOverrides(store)).username ?? null;
}

export const resetMockProfile = (store: KeyValueStore) => store.remove(KEY);

/**
 * Mock UC-04 (API-13). Hạn đổi BR-32 theo `*CooldownDays` của fixture; còn hạn → 409 COOLDOWN_ACTIVE kèm
 * `details.nextChangeAt`. Username trùng → 409 USERNAME_TAKEN; sai quy tắc → 422. Cấp lấy từ mock đổi cấp,
 * huy hiệu ghim lấy từ mock huy hiệu; tên mặc định là tên của phiên đăng nhập.
 */
export function createMockProfileRepository(
  store: KeyValueStore = createMemoryKeyValueStore(),
  getFullName: () => string | null = () => null,
  stats?: LearnerStatsPort,
  getUsername: () => string | null = () => null,
): ProfileRepository {
  const current = async (): Promise<Profile> => {
    const o = await readOverrides(store);
    const badges = await readMockBadges(store);
    const social = await mockSocialCounts(store);
    const totals = stats ? await stats.read() : null;
    const base = clone(data);
    return {
      ...base,
      ...totals,
      fullName: getFullName() ?? base.fullName,
      username: getUsername() ?? base.username,
      hasPassword: !(await readMockGoogleAccount(store)),
      ...o,
      cefrLevel: await mockCurrentLevel(store),
      friendCount: social.friendCount,
      pendingRequestCount: social.pendingRequestCount,
      displayedBadges: badges
        .filter((b) => b.isDisplayed)
        .map((b) => ({ badgeId: b.badgeId, category: b.category, tier: b.tier, description: b.description })),
    };
  };
  const write = async (patch: Overrides) => store.set(KEY, JSON.stringify({ ...(await readOverrides(store)), ...patch }));
  const cooldown = (nextAt: string | null) => {
    if (nextAt && Date.parse(nextAt) > Date.now()) {
      throw new ApiRequestError(409, COOLDOWN_ACTIVE, COOLDOWN_ACTIVE, { nextChangeAt: nextAt });
    }
  };

  return {
    getProfile: async () => {
      const p = await current();
      return mockCall(() => p, p);
    },
    updateFullName: async (fullName) => {
      const p = await current();
      await mockCall(() => null, null);
      cooldown(p.fullNameNextChangeAt);
      if (fullName.length < 1 || fullName.length > 100) throw new ApiRequestError(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED');
      await write({ fullName, fullNameNextChangeAt: new Date(Date.now() + p.fullNameCooldownDays * DAY).toISOString() });
      return current();
    },
    updateUsername: async (username) => {
      const p = await current();
      await mockCall(() => null, null);
      if (p.username !== null) cooldown(p.usernameNextChangeAt);
      if (username.length < 1 || username.length > p.usernameMaxLength || !USERNAME_RULE.test(username)) {
        throw new ApiRequestError(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED');
      }
      if (TAKEN.includes(username)) throw new ApiRequestError(409, USERNAME_TAKEN, USERNAME_TAKEN);
      await write({ username, usernameNextChangeAt: new Date(Date.now() + p.usernameCooldownDays * DAY).toISOString() });
      return current();
    },
    uploadAvatar: async (file) => {
      await mockCall(() => null, null);
      if (file.size > 5 * 1024 * 1024) throw new ApiRequestError(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED');
      await write({ avatarUrl: file.uri });
      return current();
    },
  };
}
