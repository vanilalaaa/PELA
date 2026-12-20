import socialFixture from '@pela/fixtures/mock/social.json';
import { clone, fixture, mockCall } from '../../../core/infrastructure/mock';
import { ApiRequestError } from '../../../core/infrastructure/http/ApiRequestError';
import { createMemoryKeyValueStore, type KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import type { SocialRepository } from '../application/SocialRepository';
import { matchesQuery } from '../application/socialRules';
import {
  REPORT_ALREADY_OPEN,
  REQUEST_PENDING,
  type FriendRequest,
  type PublicProfile,
  type Relation,
  type UserCard,
} from '../application/types';
import type { CefrLevel } from '../../../domain/types';

interface DirectoryUser {
  userId: string;
  fullName: string;
  username: string | null;
  avatarUrl: string | null;
  cefrLevel: CefrLevel;
  currentStreak: number;
  status: 'active' | 'suspended' | 'pending_deletion';
  displayedBadges: PublicProfile['displayedBadges'];
}
interface StoredRequest {
  requestId: string;
  userId: string;
  createdAt: string;
}
export interface MockSocialState {
  friends: string[];
  incoming: StoredRequest[];
  outgoing: StoredRequest[];
  blocked: string[];
  /** Người đã bị mình báo cáo và báo cáo còn mở (UC-26 E1). */
  reported: string[];
}
const data = fixture<{
  selfUserId: string;
  users: DirectoryUser[];
  initial: Omit<MockSocialState, 'reported'> & { blockedMe: string[] };
}>(socialFixture);
const KEY = 'mock.social';

const initialState = (): MockSocialState => {
  const i = clone(data.initial);
  return { friends: i.friends, incoming: i.incoming, outgoing: i.outgoing, blocked: i.blocked, reported: [] };
};

export async function readMockSocial(store: KeyValueStore): Promise<MockSocialState> {
  try {
    const raw = await store.get(KEY);
    return raw ? { ...initialState(), ...(JSON.parse(raw) as MockSocialState) } : initialState();
  } catch {
    return initialState();
  }
}
export const resetMockSocial = (store: KeyValueStore) => store.remove(KEY);

/** Id bạn bè hiện tại, đã bỏ người chặn (bảng xếp hạng của server giả). */
export async function readMockFriendIds(store: KeyValueStore): Promise<string[]> {
  const s = await readMockSocial(store);
  return s.friends.filter((id) => !s.blocked.includes(id));
}

/** Số bạn và số lời mời nhận được (hiện ở 28 Hồ sơ). */
export async function mockSocialCounts(store: KeyValueStore): Promise<{ friendCount: number; pendingRequestCount: number }> {
  const s = await readMockSocial(store);
  return { friendCount: s.friends.length, pendingRequestCount: s.incoming.length };
}

const notFound = () => new ApiRequestError(404, 'NOT_FOUND', 'NOT_FOUND');
const userOf = (id: string) => data.users.find((u) => u.userId === id);
/** Người dùng mình được thấy: tồn tại, đang hoạt động, không phải mình, không chặn nhau. */
const visible = (s: MockSocialState, u: DirectoryUser | undefined): u is DirectoryUser =>
  !!u && u.userId !== data.selfUserId && u.status === 'active' && !s.blocked.includes(u.userId) && !data.initial.blockedMe.includes(u.userId);

function relationOf(s: MockSocialState, id: string): { relation: Relation; requestId: string | null } {
  if (s.friends.includes(id)) return { relation: 'friend', requestId: null };
  const out = s.outgoing.find((r) => r.userId === id);
  if (out) return { relation: 'outgoing', requestId: out.requestId };
  const inc = s.incoming.find((r) => r.userId === id);
  if (inc) return { relation: 'incoming', requestId: inc.requestId };
  return { relation: 'none', requestId: null };
}
const cardOf = (s: MockSocialState, u: DirectoryUser): UserCard => ({
  userId: u.userId,
  fullName: u.fullName,
  username: u.username,
  avatarUrl: u.avatarUrl,
  cefrLevel: u.cefrLevel,
  ...relationOf(s, u.userId),
});
const requestOf = (s: MockSocialState, r: StoredRequest): FriendRequest | null => {
  const u = userOf(r.userId);
  return visible(s, u) ? { requestId: r.requestId, user: cardOf(s, u), createdAt: r.createdAt } : null;
};
const compact = <T,>(xs: (T | null)[]) => xs.filter((x): x is T => x !== null);

/**
 * Mock UC-05 / UC-26 (API-14). Trạng thái lưu ở mockStore. Quy tắc như server: tìm không phân biệt dấu, loại mình /
 * đình chỉ / chờ xoá / người đã chặn nhau; gửi lời mời cho người đã gửi cho mình = chấp nhận; gửi trùng → 409
 * REQUEST_PENDING; chặn xóa kết bạn + lời mời hai phía, hồ sơ người bị chặn → 404; báo cáo đang mở → 409.
 */
export function createMockSocialRepository(store: KeyValueStore = createMemoryKeyValueStore()): SocialRepository {
  const read = () => readMockSocial(store);
  const write = (s: MockSocialState) => store.set(KEY, JSON.stringify(s));
  const call = async <T,>(run: (s: MockSocialState) => T | Promise<T>, empty: T): Promise<T> => {
    const s = await read();
    return mockCall(() => run(s), empty);
  };
  const act = async <T,>(run: (s: MockSocialState) => T | Promise<T>): Promise<T> => {
    const s = await read();
    await mockCall(() => null, null);
    const result = await run(s);
    await write(s);
    return result;
  };

  return {
    listFriends: () => call((s) => compact(s.friends.map((id) => (visible(s, userOf(id)) ? cardOf(s, userOf(id)!) : null))), []),
    listRequests: () =>
      call(
        (s) => ({ incoming: compact(s.incoming.map((r) => requestOf(s, r))), outgoing: compact(s.outgoing.map((r) => requestOf(s, r))) }),
        { incoming: [], outgoing: [] },
      ),
    searchUsers: (query) => call((s) => data.users.filter((u) => visible(s, u) && matchesQuery(u, query)).map((u) => cardOf(s, u)), []),
    getPublicProfile: (userId) =>
      call(
        (s) => {
          const u = userOf(userId);
          if (!visible(s, u)) throw notFound();
          return {
            userId: u.userId,
            fullName: u.fullName,
            username: u.username,
            avatarUrl: u.avatarUrl,
            cefrLevel: u.cefrLevel,
            currentStreak: u.currentStreak,
            displayedBadges: clone(u.displayedBadges),
            ...relationOf(s, u.userId),
          };
        },
        undefined as unknown as PublicProfile,
      ),
    sendRequest: (userId) =>
      act((s) => {
        if (!visible(s, userOf(userId))) throw notFound();
        const rel = relationOf(s, userId);
        if (rel.relation === 'friend') throw new ApiRequestError(409, 'ALREADY_FRIENDS', 'ALREADY_FRIENDS');
        if (rel.relation === 'outgoing') throw new ApiRequestError(409, REQUEST_PENDING, REQUEST_PENDING);
        if (rel.relation === 'incoming') {
          // Người kia đã gửi cho mình: coi là chấp nhận, không tạo lời mời thứ hai.
          s.incoming = s.incoming.filter((r) => r.userId !== userId);
          s.friends.push(userId);
          return { relation: 'friend' as const, requestId: null };
        }
        const requestId = `d7000000-0000-4000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`;
        s.outgoing.push({ requestId, userId, createdAt: new Date().toISOString() });
        return { relation: 'outgoing' as const, requestId };
      }),
    respondRequest: (requestId, accept) =>
      act((s) => {
        const r = s.incoming.find((x) => x.requestId === requestId);
        if (!r) throw notFound();
        s.incoming = s.incoming.filter((x) => x.requestId !== requestId);
        if (accept) s.friends.push(r.userId);
      }),
    cancelRequest: (requestId) =>
      act((s) => {
        if (!s.outgoing.some((x) => x.requestId === requestId)) throw notFound();
        s.outgoing = s.outgoing.filter((x) => x.requestId !== requestId);
      }),
    removeFriend: (userId) =>
      act((s) => {
        s.friends = s.friends.filter((id) => id !== userId);
      }),
    listBlocked: () => call((s) => compact(s.blocked.map((id) => (userOf(id) ? cardOf(s, userOf(id)!) : null))), []),
    block: (userId) =>
      act((s) => {
        if (userId === data.selfUserId) throw new ApiRequestError(422, 'CANNOT_BLOCK_SELF', 'CANNOT_BLOCK_SELF');
        // K13: id không tồn tại vẫn thành công, không báo gì.
        if (!userOf(userId)) return;
        s.friends = s.friends.filter((id) => id !== userId);
        s.incoming = s.incoming.filter((r) => r.userId !== userId);
        s.outgoing = s.outgoing.filter((r) => r.userId !== userId);
        if (!s.blocked.includes(userId)) s.blocked.push(userId);
      }),
    unblock: (userId) =>
      act((s) => {
        // Bỏ chặn không khôi phục kết bạn trước đó.
        s.blocked = s.blocked.filter((id) => id !== userId);
      }),
    report: (input) =>
      act((s) => {
        if (!visible(s, userOf(input.targetId)) && !s.blocked.includes(input.targetId)) throw notFound();
        if (input.reason === 'other' && !(input.note ?? '').trim()) throw new ApiRequestError(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED');
        if ((input.note ?? '').length > 200) throw new ApiRequestError(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED');
        if (s.reported.includes(input.targetId)) throw new ApiRequestError(409, REPORT_ALREADY_OPEN, REPORT_ALREADY_OPEN);
        s.reported.push(input.targetId);
      }),
  };
}
