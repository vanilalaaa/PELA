import type { SettingsRepository } from './SettingsRepository';
import type { AppRatingInput, AppReportInput, NotificationPreference } from './types';

export const REPORT_MESSAGE_MAX = 1000;
export const RATING_COMMENT_MAX = 500;
export const NOTIFICATIONS_PAGE_SIZE = 20;

/** UC-31: nội dung không rỗng và ≤ 1.000 ký tự. */
export function isValidAppReport(input: Pick<AppReportInput, 'message'>): boolean {
  const length = input.message.trim().length;
  return length > 0 && length <= REPORT_MESSAGE_MAX;
}

/** UC-28: 1–5 sao; góp ý (nếu có) ≤ 500 ký tự. */
export function isValidRating(input: Pick<AppRatingInput, 'stars' | 'comment'>): boolean {
  return Number.isInteger(input.stars) && input.stars >= 1 && input.stars <= 5 && (input.comment ?? '').length <= RATING_COMMENT_MAX;
}

/** UC-27: giờ nhắc HH:mm (00:00–23:59). */
export function isValidRemindTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Công tắc loại thông báo; tắt công tắc chính thì mọi loại không còn hiệu lực (UC-27 A1). */
export const NOTIFICATION_TOGGLES = ['dailyReminder', 'streakAtRisk', 'newContent', 'friendRequest', 'friendOvertake', 'writingFeedback'] as const;
export type NotificationToggle = (typeof NOTIFICATION_TOGGLES)[number];

/** Giá trị phụ hàng "Thông báo" ở Cài đặt: theo công tắc chính. */
export function notificationsSummary(pref: Pick<NotificationPreference, 'masterEnabled'>): 'on' | 'off' {
  return pref.masterEnabled ? 'on' : 'off';
}

export interface SettingsUseCases extends SettingsRepository {
  isValidAppReport: typeof isValidAppReport;
  isValidRating: typeof isValidRating;
  isValidRemindTime: typeof isValidRemindTime;
}

export function createSettingsUseCases(repo: SettingsRepository): SettingsUseCases {
  return {
    getNotificationPreference: () => repo.getNotificationPreference(),
    updateNotificationPreference: (patch) => repo.updateNotificationPreference(patch),
    listNotifications: (page, limit) => repo.listNotifications(page, limit),
    markNotificationsRead: (target) => repo.markNotificationsRead(target),
    rateApp: (input) => repo.rateApp(input),
    reportProblem: (input) => repo.reportProblem(input),
    getHelp: (lang) => repo.getHelp(lang),
    getAbout: (lang) => repo.getAbout(lang),
    isValidAppReport,
    isValidRating,
    isValidRemindTime,
  };
}
