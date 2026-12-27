import type { OutboxFate } from '../../../core/application/outboxFate';
import type { IdGeneratorPort } from '../../../core/application/idGenerator';
import type { AppReportOutbox } from './AppReportOutbox';
import { applyReportFate, submitOrQueue, type ReportOutcome } from './reportOutbox';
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

/** Đăng ký thiết bị chỉ đi qua `PushUseCases`. */
export interface SettingsUseCases extends Omit<SettingsRepository, 'registerDevice' | 'unregisterDevice'> {
  /** Id báo lỗi do client sinh; giữ nguyên qua các lần bấm gửi lại (UC-31 A2). */
  newReportId(): string;
  /** Gửi báo lỗi; mất mạng thì xếp hàng gửi sau ('queued'). Server từ chối thì ném lỗi. */
  submitReport(userId: string, input: AppReportInput): Promise<ReportOutcome>;
  /** Ghi số phận của một báo cáo chờ sau sync push: xong hoặc bị từ chối thì bỏ, lỗi tạm thì giữ. */
  applyReportFate(userId: string, input: AppReportInput, fate: OutboxFate): Promise<void>;
  pendingReportCount(userId: string): Promise<number>;
  isValidAppReport: typeof isValidAppReport;
  isValidRating: typeof isValidRating;
  isValidRemindTime: typeof isValidRemindTime;
}

export function createSettingsUseCases(repo: SettingsRepository, reportOutbox: AppReportOutbox, ids: IdGeneratorPort): SettingsUseCases {
  return {
    newReportId: () => ids.newId(),
    submitReport: (userId, input) => submitOrQueue(userId, input, (i) => repo.reportProblem(i), reportOutbox),
    applyReportFate: (userId, input, fate) => applyReportFate(userId, input.reportId, fate, reportOutbox),
    pendingReportCount: async (userId) => (await reportOutbox.pending(userId)).length,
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
