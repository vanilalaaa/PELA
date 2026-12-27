import type { Schemas } from '@pela/api-contract';
import { toCefrLevel } from '../../../core/infrastructure/http/cefrMapper';
import { toDisplayedBadge } from '../../profile/infrastructure/profileMappers';
import type { FriendRequest, PublicProfile, Relation, UserCard } from '../application/types';

type UserCardDto = Schemas['UserCard'];

const toRelation = (r: string): Relation => (r === 'friend' || r === 'outgoing' || r === 'incoming' ? r : 'none');

export const toUserCard = (dto: UserCardDto): UserCard => ({
  userId: dto.userId,
  fullName: dto.fullName,
  username: dto.username ?? null,
  avatarUrl: dto.avatarUrl ?? null,
  cefrLevel: toCefrLevel(dto.cefrLevel),
  relation: toRelation(dto.relation),
  requestId: dto.requestId ?? null,
});

/** `GET /users/blocked` chỉ có tên, username, ảnh: không có bậc và quan hệ. */
export const toBlockedCard = (dto: { userId: string; fullName: string; username?: string | null; avatarUrl?: string | null }): UserCard => ({
  userId: dto.userId,
  fullName: dto.fullName,
  username: dto.username ?? null,
  avatarUrl: dto.avatarUrl ?? null,
  cefrLevel: null,
  relation: 'none',
  requestId: null,
});

export const toFriendRequest = (dto: Schemas['FriendRequestItem']): FriendRequest => ({
  requestId: dto.requestId,
  user: toUserCard(dto.user),
  createdAt: dto.createdAt,
});

type PublicProfileDto = {
  userId: string;
  fullName: string;
  username?: string | null;
  avatarUrl?: string | null;
  cefrLevel?: string | null;
  currentStreak: number;
  featuredBadges: Schemas['FeaturedBadge'][];
  relation: string;
  requestId?: string | null;
};

/** Hồ sơ công khai (UC-04 A1): chỉ tên, ảnh, bậc, streak, huy hiệu nổi bật; không có sao và số bạn. */
export const toPublicProfile = (dto: PublicProfileDto): PublicProfile => ({
  userId: dto.userId,
  fullName: dto.fullName,
  username: dto.username ?? null,
  avatarUrl: dto.avatarUrl ?? null,
  cefrLevel: toCefrLevel(dto.cefrLevel) ?? 'A1',
  currentStreak: dto.currentStreak,
  displayedBadges: dto.featuredBadges.map(toDisplayedBadge),
  relation: toRelation(dto.relation),
  requestId: dto.requestId ?? null,
});
