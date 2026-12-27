import type { CefrLevel, IsoDateTime } from '../../../domain/types';
import type { DisplayedBadge } from '../../profile/application/types';

/** UC-05 bạn bè, UC-26 chặn/báo cáo (SRS 4.1.4 Friendship, 4.1.33 User block, 4.1.34 User report). */

/** Quan hệ của mình với người kia: không có / bạn bè / mình đã gửi lời mời / người kia đã gửi cho mình. */
export type Relation = 'none' | 'friend' | 'outgoing' | 'incoming';

/** Thẻ người dùng ở danh sách và tìm kiếm: chỉ tên, avatar, bậc, @id (Profile.View.Public). */
export interface UserCard {
  userId: string;
  fullName: string;
  username: string | null;
  avatarUrl: string | null;
  cefrLevel: CefrLevel | null;
  relation: Relation;
  /** Id lời mời đang chờ (outgoing / incoming), dùng để chấp nhận, từ chối, hủy. */
  requestId: string | null;
}

export interface FriendRequest {
  requestId: string;
  user: UserCard;
  createdAt: IsoDateTime;
}

export interface FriendRequests {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

/** Hồ sơ công khai (Profile.View.Public): không email, không bài viết, không sao, không số bạn. */
export interface PublicProfile {
  userId: string;
  fullName: string;
  username: string | null;
  avatarUrl: string | null;
  cefrLevel: CefrLevel;
  currentStreak: number;
  displayedBadges: DisplayedBadge[];
  relation: Relation;
  requestId: string | null;
}

/** Năm lý do báo cáo theo SRS 4.1.34 (user_report.reason). */
export type ReportReason = 'spam' | 'offensive_name' | 'impersonation' | 'inappropriate_avatar' | 'other';

export interface ReportUserInput {
  /** Id do client sinh (gửi lại an toàn). */
  reportId: string;
  targetId: string;
  reason: ReportReason;
  /** Bắt buộc khi reason = other, ≤ 200 ký tự. */
  note: string | null;
}

/** Kết quả gửi lời mời: server coi là chấp nhận nếu người kia đã gửi cho mình trước (không tạo lời mời thứ hai). */
export type SendRequestResult = { relation: 'outgoing' | 'friend'; requestId: string | null };

export const REQUEST_PENDING = 'REQUEST_PENDING';
export const REPORT_ALREADY_OPEN = 'REPORT_ALREADY_OPEN';
/** Đã là bạn bè (409, gửi lời mời). */
export const ALREADY_FRIENDS = 'ALREADY_FRIENDS';
/** Lời mời đã được xử lý ở nơi khác: chấp nhận, từ chối hoặc hủy (409). */
export const REQUEST_NOT_PENDING = 'REQUEST_NOT_PENDING';
/** Sai vai trò với lời mời, vd. người gửi bấm chấp nhận (403, K12). */
export const REQUEST_ACTION_NOT_ALLOWED = 'REQUEST_ACTION_NOT_ALLOWED';
