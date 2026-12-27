import type {
  AboutContent,
  AppRatingInput,
  AppReportInput,
  AppReportReceipt,
  HelpContent,
  NotificationPage,
  NotificationPreference,
  NotificationPreferencePatch,
} from './types';
import type { DeviceRegistry } from './push';

export interface SettingsRepository extends DeviceRegistry {
  getNotificationPreference(): Promise<NotificationPreference>;
  updateNotificationPreference(patch: NotificationPreferencePatch): Promise<NotificationPreference>;
  listNotifications(page: number, limit: number): Promise<NotificationPage>;
  /** Trả số thông báo chưa đọc còn lại. */
  markNotificationsRead(target: { ids: string[] } | { all: true }): Promise<number>;
  rateApp(input: AppRatingInput): Promise<{ ratingId: string }>;
  reportProblem(input: AppReportInput): Promise<AppReportReceipt>;
  getHelp(lang: string): Promise<HelpContent>;
  getAbout(lang: string): Promise<AboutContent>;
}
