import type { IsoDateTime } from '../../../domain/types';

/** UC-27 thông báo, UC-28 đánh giá, UC-31 báo lỗi, Settings.Help/About (SRS 4.1.35–4.1.37, 4.1.40). Hình dạng theo openapi. */
export interface NotificationPreference {
  /** Tắt thì không gửi push loại nào; hộp thư vẫn có thông báo (UC-27 A1). */
  masterEnabled: boolean;
  dailyReminder: boolean;
  /** HH:mm theo múi giờ learner; mặc định 20:00. */
  remindTime: string;
  streakAtRisk: boolean;
  newContent: boolean;
  friendRequest: boolean;
  friendOvertake: boolean;
  writingFeedback: boolean;
}

/** PATCH /settings/notifications: chỉ các trường thay đổi. */
export type NotificationPreferencePatch = Partial<NotificationPreference>;

export type NotificationType =
  | 'friend_request'
  | 'friend_accepted'
  | 'writing_graded'
  | 'new_content'
  | 'friend_overtake'
  | 'badge_earned'
  | 'level_completed';

export interface NotificationActor {
  userId: string;
  fullName: string | null;
  username: string | null;
  avatarUrl: string | null;
}

/** Nội dung hiển thị do client dựng theo `type`, `payload` (chỉ id) và `actor` (API-51). */
export interface AppNotification {
  notificationId: string;
  /** Giá trị ngoài danh sách `NotificationType` vẫn hiện được bằng nội dung chung. */
  type: string;
  payload: Record<string, unknown>;
  actor: NotificationActor | null;
  readAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface NotificationPage {
  items: AppNotification[];
  page: number;
  limit: number;
  total: number;
  unreadCount: number;
}

export interface AppRatingInput {
  /** 1–5 */
  stars: number;
  /** ≤ 500 ký tự */
  comment: string | null;
  appVersion: string | null;
}

export type AppReportCategory = 'bug' | 'wrong_content' | 'suggestion' | 'other';

export interface AppReportContext {
  screen?: string;
  appVersion?: string;
  device?: string;
  os?: string;
}

export interface AppReportInput {
  /** Id do client sinh; offline thì xếp hàng gửi sau (UC-31 A2). */
  reportId: string;
  category: AppReportCategory;
  /** ≤ 1.000 ký tự. */
  message: string;
  /** Lắc máy để báo cáo để sau (GAP): luôn là `settings`. */
  source: 'settings';
  context: AppReportContext;
  questionId: string | null;
  clipId: string | null;
}

export interface AppReportReceipt {
  reportId: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: IsoDateTime;
}

export interface HelpFaq {
  question: string;
  answer: string;
}

export interface HelpContent {
  lang: string;
  faqs: HelpFaq[];
}

/** Liên kết null = chưa có nội dung: màn ẩn mục đó. */
export interface AboutContent {
  lang: string;
  description: string | null;
  termsUrl: string | null;
  privacyUrl: string | null;
  supportEmail: string | null;
}
