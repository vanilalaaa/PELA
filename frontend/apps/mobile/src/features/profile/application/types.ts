import type { CefrLevel, IsoDateTime } from '../../../domain/types';
import type { BadgeCategory } from '../../gamification/application/types';

/** Huy hiệu đang ghim (BR-22), tối đa 3, hiện trên hồ sơ và bảng xếp hạng. */
export interface DisplayedBadge {
  badgeId: string;
  category: BadgeCategory;
  tier: number;
  /** Mốc của huy hiệu do server trả (vd. "Streak 7 ngày"). */
  description: string;
}

/**
 * Hồ sơ của mình (UC-04, Profile.View.Own; SRS 4.1.1 User, 4.1.32 User stats). Mọi số do server tính (BR-23).
 * Hạn đổi tên/username và số ngày chờ do server trả (BR-32, MNT-3): UI không tự cộng ngày.
 */
export interface Profile {
  userId: string;
  fullName: string;
  /** null khi chưa đặt: lần đặt đầu không bị khoá. */
  username: string | null;
  avatarUrl: string | null;
  cefrLevel: CefrLevel;
  starTotal: number;
  currentStreak: number;
  /** Số từ đã học: thẻ ôn ở trạng thái review hoặc mastered (AS-14). */
  wordsLearned: number;
  friendCount: number;
  /** Lời mời kết bạn đang chờ mình trả lời (chấm đỏ ở nút Bạn bè). */
  pendingRequestCount: number;
  displayedBadges: DisplayedBadge[];
  /** Thời điểm được đổi lại; null hoặc đã qua = đổi được ngay. */
  fullNameNextChangeAt: IsoDateTime | null;
  usernameNextChangeAt: IsoDateTime | null;
  /** Số ngày chờ sau mỗi lần đổi (BR-32), để báo trước khi lưu. */
  fullNameCooldownDays: number;
  usernameCooldownDays: number;
  /** Độ dài tối đa username theo server (API-13). */
  usernameMaxLength: number;
  /** false = tài khoản đăng nhập bằng Google, chưa có mật khẩu (CO-6, API-25): ẩn Đổi mật khẩu, xóa tài khoản xác nhận bằng chữ XÓA. */
  hasPassword: boolean;
}

/** Ảnh đã nén, sẵn sàng tải lên (multipart). */
export interface AvatarUpload {
  uri: string;
  mimeType: 'image/jpeg';
  size: number;
}

export type ProfileField = 'fullName' | 'username';

/** Lỗi theo từng trường khi lưu (UC-04 E2; chỉ trường lỗi báo, trường kia vẫn lưu). */
export type FieldSaveError =
  | { kind: 'cooldown'; nextChangeAt: IsoDateTime | null }
  | { kind: 'taken' }
  | { kind: 'invalid' }
  | { kind: 'network' }
  | { kind: 'unknown' };

export const COOLDOWN_ACTIVE = 'COOLDOWN_ACTIVE';
export const USERNAME_TAKEN = 'USERNAME_TAKEN';
