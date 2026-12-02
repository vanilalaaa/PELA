import type { SnapshotStore } from '../../../core/application/snapshot';
import type { IdGeneratorPort } from '../../../core/application/idGenerator';
import type { SocialRepository } from './SocialRepository';
import type { FriendRequests, UserCard } from './types';
import { matchesQuery, searchQueryValid, validateReport } from './socialRules';

/** Dữ liệu màn Bạn bè lưu để xem offline (danh sách bạn + lời mời). */
export interface FriendsSnapshot {
  friends: UserCard[];
  requests: FriendRequests;
}

/** Dạng lưu ảnh chụp; dữ liệu hỏng hoặc khuôn cũ → null. */
export function parseFriendsSnapshot(raw: unknown): FriendsSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<FriendsSnapshot>;
  if (!Array.isArray(s.friends) || !s.requests || !Array.isArray(s.requests.incoming) || !Array.isArray(s.requests.outgoing)) return null;
  return s as FriendsSnapshot;
}

export interface SocialUseCases extends SocialRepository {
  loadFriends(): Promise<FriendsSnapshot>;
  snapshots: SnapshotStore<FriendsSnapshot>;
  searchQueryValid: typeof searchQueryValid;
  validateReport: typeof validateReport;
  matchesQuery: typeof matchesQuery;
  /** Id báo cáo do client sinh, giữ nguyên khi gửi lại (UC-26). */
  newReportId(): string;
}

export function createSocialUseCases(repo: SocialRepository, snapshots: SnapshotStore<FriendsSnapshot>, ids: IdGeneratorPort): SocialUseCases {
  return {
    ...repo,
    searchUsers: (q) => repo.searchUsers(q.trim()),
    loadFriends: async () => {
      const [friends, requests] = await Promise.all([repo.listFriends(), repo.listRequests()]);
      return { friends, requests };
    },
    snapshots,
    searchQueryValid,
    validateReport,
    matchesQuery,
    newReportId: () => ids.newId(),
  };
}
