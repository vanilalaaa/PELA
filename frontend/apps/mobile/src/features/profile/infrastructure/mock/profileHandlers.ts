import type { Schemas } from '@pela/api-contract';
import { toCefrLevel } from '../../../../core/infrastructure/http/cefrMapper';
import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { SELF_USER_ID, communityModel } from '../../../../core/infrastructure/fakeServer/communityModel';

/**
 * `/profile/me`, `/account` (GET, PATCH) và `/account/avatar` của server giả (UC-04). Họ tên, username, ảnh, hạn đổi tên đọc và
 * ghi ở mô hình cộng đồng; sao, streak đọc từ sổ chung (BR-23). Đổi tên mỗi 10 ngày, username mỗi 30 ngày (BR-32).
 */

export const PROFILE_SCENARIOS = { cooldownActive: 'profile.cooldownActive' } as const;
export const PROFILE_SCENARIO_DESCRIPTIONS: Record<string, string> = {
  [PROFILE_SCENARIOS.cooldownActive]: 'Hồ sơ: họ tên và username đang trong thời gian chờ đổi',
};

/** Ảnh mẫu 16x16 thay cho ảnh người dùng tải lên (fetch giả không đọc được nội dung multipart). */
const MOCK_AVATAR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGOoWHCJJMQwqmFUw/DVAAAlAuoQsjRJlQAAAABJRU5ErkJggg==';
const USERNAME_RULE = /^[a-z0-9._]{3,30}$/;
const SCENARIO_COOLDOWN_DAYS = 3;
const DAY = 86_400_000;

export interface ProfileSources {
  /** Bậc học hiện tại (kho cấp độ; chuyển sang server giả ở M3). */
  learnerLevel(): Promise<string | null>;
}

export function registerProfileHandlers(server: FakeServer, sources: ProfileSources): void {
  const community = communityModel(server);
  for (const [id, description] of Object.entries(PROFILE_SCENARIO_DESCRIPTIONS)) server.defineScenario({ id, description });

  const futureOrNull = (iso: string | null) => (iso && Date.parse(iso) > server.now() ? iso : null);
  const changeableAt = (stored: string | null) =>
    server.isScenario(PROFILE_SCENARIOS.cooldownActive) ? new Date(server.now() + SCENARIO_COOLDOWN_DAYS * DAY).toISOString() : futureOrNull(stored);

  const account = async (): Promise<Schemas['Account']> => {
    const self = community.self();
    return {
      userId: SELF_USER_ID,
      email: community.email(),
      hasPassword: community.hasPassword(),
      fullName: community.selfName(),
      username: community.selfUsername(),
      avatarUrl: self.avatarUrl,
      status: 'active',
      cefrLevel: toCefrLevel(await sources.learnerLevel()) ?? undefined,
      timezone: 'Asia/Ho_Chi_Minh',
      fullNameChangeableAt: changeableAt(self.fullNameChangeableAt),
      usernameChangeableAt: changeableAt(self.usernameChangeableAt),
    };
  };

  server.on('GET /account', async () => reply(200, await account()));

  server.on('GET /profile/me', async () => {
    const totals = community.stats.totals(SELF_USER_ID);
    return reply(200, {
      userId: SELF_USER_ID,
      fullName: community.selfName(),
      username: community.selfUsername(),
      avatarUrl: community.self().avatarUrl,
      cefrLevel: await sources.learnerLevel(),
      starTotal: totals.starTotal,
      currentStreak: totals.currentStreak,
      wordsLearned: community.wordsLearned(),
      friendCount: community.friendIds().length,
      pendingRequestCount: community.incoming().length,
      featuredBadges: community.featuredOf(SELF_USER_ID),
    });
  });

  server.on('PATCH /account', async (req) => {
    const body = (req.body ?? {}) as { fullName?: unknown; username?: unknown };
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : null;
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : null;
    const self = community.self();

    const errors: { field: string; code: string }[] = [];
    if (fullName !== null && (fullName.length === 0 || fullName.length > 100)) errors.push({ field: 'fullName', code: 'INVALID' });
    if (username !== null && username !== '' && !USERNAME_RULE.test(username)) errors.push({ field: 'username', code: 'INVALID' });
    if (errors.length) return fail(422, 'VALIDATION_FAILED', { details: errors });

    // Trường bỏ trống hoặc trùng giá trị hiện tại thì không đổi và không tính thời gian chờ.
    const nameChanged = fullName !== null && fullName !== community.selfName();
    const usernameChanged = username !== null && username !== '' && username !== community.selfUsername();

    if (nameChanged && changeableAt(self.fullNameChangeableAt) && community.selfName() !== null) {
      return fail(409, 'COOLDOWN_ACTIVE', { details: { field: 'fullName', nextChangeAt: changeableAt(self.fullNameChangeableAt) } });
    }
    // Lần đặt username đầu tiên không phải chờ.
    if (usernameChanged && community.selfUsername() !== null && changeableAt(self.usernameChangeableAt)) {
      return fail(409, 'COOLDOWN_ACTIVE', { details: { field: 'username', nextChangeAt: changeableAt(self.usernameChangeableAt) } });
    }
    if (usernameChanged && community.users.some((u) => u.username === username && u.userId !== SELF_USER_ID)) {
      return fail(409, 'USERNAME_TAKEN', { details: { field: 'username' } });
    }

    if (nameChanged) community.setFullName(fullName);
    if (usernameChanged) community.setUsername(username);
    community.commit();
    return reply(200, await account());
  });

  server.on('POST /account/avatar', async () => {
    community.setAvatar(MOCK_AVATAR);
    community.commit();
    return reply(200, await account());
  });
}
