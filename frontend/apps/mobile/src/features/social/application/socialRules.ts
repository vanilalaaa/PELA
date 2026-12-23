import {
  ALREADY_FRIENDS,
  REPORT_ALREADY_OPEN,
  REQUEST_ACTION_NOT_ALLOWED,
  REQUEST_NOT_PENDING,
  REQUEST_PENDING,
  type FriendRequests,
  type ReportReason,
  type Relation,
  type UserCard,
} from './types';

/** Độ dài tối đa ghi chú báo cáo "Khác" (UC-26, Friend.Report). */
export const REPORT_NOTE_MAX = 200;
/** Từ 2 ký tự mới tìm (Friend.Search.Query). */
export const SEARCH_MIN_CHARS = 2;

export const REPORT_REASONS: readonly ReportReason[] = ['spam', 'offensive_name', 'impersonation', 'inappropriate_avatar', 'other'];

/** Chuẩn hóa để tìm không phân biệt dấu tiếng Việt: NFD, bỏ dấu, đ → d, chữ thường, gộp khoảng trắng. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export const searchQueryValid = (q: string) => normalizeSearch(q).length >= SEARCH_MIN_CHARS;

/** Khớp theo tên hoặc @id (bỏ @ đầu truy vấn). */
export function matchesQuery(card: Pick<UserCard, 'fullName' | 'username'>, query: string): boolean {
  const q = normalizeSearch(query).replace(/^@/, '');
  if (!q) return false;
  return normalizeSearch(card.fullName).includes(q) || normalizeSearch(card.username ?? '').includes(q);
}

export type RelationAction = 'add' | 'cancel' | 'accept' | 'friends';

/** Nút chính theo quan hệ: Kết bạn / Hủy lời mời (đã gửi) / Chấp nhận / Bạn bè. */
export function relationAction(relation: Relation): RelationAction {
  switch (relation) {
    case 'friend':
      return 'friends';
    case 'outgoing':
      return 'cancel';
    case 'incoming':
      return 'accept';
    default:
      return 'add';
  }
}

export type ReportCheck = { ok: true; note: string | null } | { ok: false; error: 'noteRequired' | 'noteTooLong' };

/** "Khác" bắt buộc ghi chú ≤ 200 ký tự (sau khi bỏ khoảng trắng hai đầu); lý do khác không gửi ghi chú. */
export function validateReport(reason: ReportReason, note: string): ReportCheck {
  if (reason !== 'other') return { ok: true, note: null };
  const n = note.trim();
  if (n.length === 0) return { ok: false, error: 'noteRequired' };
  if (n.length > REPORT_NOTE_MAX) return { ok: false, error: 'noteTooLong' };
  return { ok: true, note: n };
}

/** Cập nhật lạc quan: bỏ một lời mời (chấp nhận, từ chối hoặc hủy). */
export function withoutRequest(r: FriendRequests, requestId: string): FriendRequests {
  return {
    incoming: r.incoming.filter((x) => x.requestId !== requestId),
    outgoing: r.outgoing.filter((x) => x.requestId !== requestId),
  };
}

/** Chấp nhận: người gửi thành bạn bè (thêm vào cuối danh sách, theo tên). */
export function withAccepted(friends: UserCard[], r: FriendRequests, requestId: string): UserCard[] {
  const req = r.incoming.find((x) => x.requestId === requestId);
  if (!req) return friends;
  return [...friends, { ...req.user, relation: 'friend' as const, requestId: null }].sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
}

export const withoutFriend = (friends: UserCard[], userId: string) => friends.filter((f) => f.userId !== userId);

export type SocialError = 'offline' | 'duplicate' | 'reportPending' | 'alreadyFriends' | 'requestHandled' | 'notAllowed' | 'notFound' | 'invalid' | 'unknown';

/** Quan hệ đã đổi ở nơi khác (lời mời đã xử lý, đã là bạn): dữ liệu trên màn đã cũ, tải lại thay vì chỉ hoàn tác. */
export const needsRefresh = (kind: SocialError): boolean => kind === 'requestHandled' || kind === 'alreadyFriends';

export function mapSocialError(e: unknown): SocialError {
  const err = e as { status?: number; code?: string } | null;
  if (err?.status === 0) return 'offline';
  if (err?.code === REPORT_ALREADY_OPEN) return 'reportPending';
  if (err?.code === REQUEST_PENDING) return 'duplicate';
  if (err?.code === ALREADY_FRIENDS) return 'alreadyFriends';
  if (err?.code === REQUEST_NOT_PENDING) return 'requestHandled';
  if (err?.code === REQUEST_ACTION_NOT_ALLOWED) return 'notAllowed';
  if (err?.status === 404) return 'notFound';
  if (err?.status === 422) return 'invalid';
  return 'unknown';
}
