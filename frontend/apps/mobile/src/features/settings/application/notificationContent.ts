import type { AppNotification } from './types';

/**
 * Đích khi chạm một thông báo; tên route khớp RootStackParamList (lớp application không import navigation). Hộp thư nằm ở
 * stack gốc nên màn của stack Luyện tập (Kết quả chấm) mở qua `PracticeDetour`, Back quay về hộp thư.
 */
export type NotificationTarget =
  | { route: 'Friends'; params: { tab: 'requests' } | undefined }
  | { route: 'Main'; params: { screen: 'Leaderboard' } | { screen: 'Roadmap'; params?: { topicId: string } } }
  | { route: 'PracticeDetour'; params: { screen: 'WritingResult'; params: { submissionId: string } } }
  | { route: 'Badges'; params: undefined }
  // Ba đích dưới chỉ dùng cho thông báo đẩy (FLOW-12): nhắc học, sắp mất streak, và loại cần tra hộp thư.
  | { route: 'ChallengeSession'; params: { type: 'daily' } }
  | { route: 'Streak'; params: undefined }
  | { route: 'NotificationInbox'; params: undefined };

export interface NotificationContent {
  /** Khóa i18n `settings.inbox.type.<kind>`; loại lạ dùng `generic`. */
  kind: 'friend_request' | 'friend_accepted' | 'friend_overtake' | 'writing_graded' | 'badge_earned' | 'new_content' | 'level_completed' | 'generic';
  /** Tham số nội suy cho bản dịch; `name` null thì màn dùng chữ "một người bạn". */
  params: { name: string | null; level: string | null; nextLevel: string | null };
  target: NotificationTarget | null;
  /** Có avatar người gửi hay không (loại xã hội). */
  hasActor: boolean;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/**
 * Dựng nội dung hiển thị từ `type`, `payload` (chỉ id) và `actor` (API-51); văn bản do client dịch theo ngôn ngữ.
 * Loại chưa biết hiện nội dung chung, không có đích.
 */
export function describeNotification(n: Pick<AppNotification, 'type' | 'payload' | 'actor'>): NotificationContent {
  const name = n.actor?.fullName ?? n.actor?.username ?? null;
  const params = { name, level: str(n.payload.level) ?? str(n.payload.cefrLevel), nextLevel: str(n.payload.nextLevel) };
  switch (n.type) {
    case 'friend_request':
      return { kind: 'friend_request', params, target: { route: 'Friends', params: { tab: 'requests' } }, hasActor: true };
    case 'friend_accepted':
      return { kind: 'friend_accepted', params, target: { route: 'Friends', params: undefined }, hasActor: true };
    case 'friend_overtake':
      return { kind: 'friend_overtake', params, target: { route: 'Main', params: { screen: 'Leaderboard' } }, hasActor: true };
    case 'writing_graded': {
      const submissionId = str(n.payload.submissionId);
      return { kind: 'writing_graded', params, target: submissionId ? { route: 'PracticeDetour', params: { screen: 'WritingResult', params: { submissionId } } } : null, hasActor: false };
    }
    case 'badge_earned':
      return { kind: 'badge_earned', params, target: { route: 'Badges', params: undefined }, hasActor: false };
    case 'new_content': {
      const topicId = str(n.payload.topicId);
      return { kind: 'new_content', params, target: { route: 'Main', params: { screen: 'Roadmap', params: topicId ? { topicId } : undefined } }, hasActor: false };
    }
    case 'level_completed':
      return { kind: 'level_completed', params, target: { route: 'Main', params: { screen: 'Roadmap' } }, hasActor: false };
    default:
      return { kind: 'generic', params, target: null, hasActor: false };
  }
}

/** Gộp trang mới vào danh sách đã có, bỏ trùng theo id (tải lại trang không nhân đôi). */
export function mergeNotificationPages(current: AppNotification[], next: AppNotification[]): AppNotification[] {
  const seen = new Set(current.map((n) => n.notificationId));
  return [...current, ...next.filter((n) => !seen.has(n.notificationId))];
}

export interface InboxView {
  items: AppNotification[];
  total: number;
  unread: number;
  /** Số trang đã tải (1 = mới có trang đầu). */
  pages: number;
  /** Đã tải thêm trang mà trang đầu trên server có thông báo chưa hiện: hiện nút "Có thông báo mới". */
  hasNewer: boolean;
}

/**
 * Áp trang đầu vừa tải lại (vào lại màn, app về từ nền, push đến) lên hộp thư đang hiện. Mới có trang đầu thì thay hẳn, để
 * thông báo mới hiện lên đầu. Đã cuộn tải thêm trang thì giữ danh sách và vị trí cuộn, cập nhật số chưa đọc, và bật `hasNewer`
 * khi trang đầu có thông báo chưa có trong danh sách (đã bật thì giữ tới khi người dùng bấm nút).
 */
export function applyInboxRefresh(current: InboxView, firstPage: { items: AppNotification[]; total: number; unreadCount: number }): InboxView {
  if (current.pages <= 1) return { items: firstPage.items, total: firstPage.total, unread: firstPage.unreadCount, pages: 1, hasNewer: false };
  const shown = new Set(current.items.map((n) => n.notificationId));
  const hasNewer = current.hasNewer || firstPage.items.some((n) => !shown.has(n.notificationId));
  return { ...current, unread: firstPage.unreadCount, hasNewer };
}
