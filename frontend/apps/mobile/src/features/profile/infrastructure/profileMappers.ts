import type { Schemas, paths } from '@pela/api-contract';
import { toCefrLevel } from '../../../core/infrastructure/http/cefrMapper';
import type { DisplayedBadge, Profile } from '../application/types';

export type ProfileMeDto = paths['/profile/me']['get']['responses'][200]['content']['application/json'];
type AccountDto = Schemas['Account'];

/**
 * Mặc định theo SRS khi openapi chưa trả (API-68): BR-32 (đổi tên mỗi 10 ngày, username mỗi 30 ngày), username tối đa 30
 * ký tự. Hạn đổi thật lấy từ `fullNameChangeableAt` / `usernameChangeableAt` của `GET /account`.
 */
export const DEFAULT_FULL_NAME_COOLDOWN_DAYS = 10;
export const DEFAULT_USERNAME_COOLDOWN_DAYS = 30;
export const DEFAULT_USERNAME_MAX_LENGTH = 30;

export const toDisplayedBadge = (b: Schemas['FeaturedBadge']): DisplayedBadge => ({
  badgeId: b.badgeId,
  category: b.category,
  tier: b.tier,
  description: b.name,
});

/** Hồ sơ của mình: `GET /profile/me` (số liệu) ghép `GET /account` (hạn đổi tên, có mật khẩu hay không). */
export function toProfile(me: ProfileMeDto, account: AccountDto): Profile {
  return {
    userId: me.userId,
    fullName: me.fullName,
    username: me.username ?? null,
    avatarUrl: me.avatarUrl ?? null,
    cefrLevel: toCefrLevel(me.cefrLevel) ?? 'A1',
    starTotal: me.starTotal,
    currentStreak: me.currentStreak,
    wordsLearned: me.wordsLearned,
    friendCount: me.friendCount,
    pendingRequestCount: me.pendingRequestCount,
    displayedBadges: me.featuredBadges.map(toDisplayedBadge),
    fullNameNextChangeAt: account.fullNameChangeableAt ?? null,
    usernameNextChangeAt: account.usernameChangeableAt ?? null,
    fullNameCooldownDays: DEFAULT_FULL_NAME_COOLDOWN_DAYS,
    usernameCooldownDays: DEFAULT_USERNAME_COOLDOWN_DAYS,
    usernameMaxLength: DEFAULT_USERNAME_MAX_LENGTH,
    hasPassword: account.hasPassword,
  };
}
