import type { Schemas } from '@pela/api-contract';
import type { AboutContent, AppNotification, AppReportReceipt, HelpContent, NotificationPage, NotificationPreference } from '../application/types';

type NotificationItemDto = {
  notificationId: string;
  type: string;
  payload: Record<string, unknown>;
  actor?: { userId: string; fullName: string | null; username: string | null; avatarUrl: string | null } | null;
  readAt?: string | null;
  createdAt: string;
};

type NotificationPageDto = { items: NotificationItemDto[]; page: number; limit: number; total: number; unreadCount: number };

type ReceiptDto = { reportId: string; status: AppReportReceipt['status']; createdAt: string };

export const toNotificationPreference = (dto: Schemas['NotificationSettings']): NotificationPreference => ({
  masterEnabled: dto.masterEnabled,
  dailyReminder: dto.dailyReminder,
  remindTime: dto.remindTime,
  streakAtRisk: dto.streakAtRisk,
  newContent: dto.newContent,
  friendRequest: dto.friendRequest,
  friendOvertake: dto.friendOvertake,
  writingFeedback: dto.writingFeedback,
});

const toNotification = (dto: NotificationItemDto): AppNotification => ({
  notificationId: dto.notificationId,
  type: dto.type,
  payload: dto.payload,
  actor: dto.actor ? { ...dto.actor } : null,
  readAt: dto.readAt ?? null,
  createdAt: dto.createdAt,
});

export const toNotificationPage = (dto: NotificationPageDto): NotificationPage => ({
  items: dto.items.map(toNotification),
  page: dto.page,
  limit: dto.limit,
  total: dto.total,
  unreadCount: dto.unreadCount,
});

export const toReceipt = (dto: ReceiptDto): AppReportReceipt => ({ reportId: dto.reportId, status: dto.status, createdAt: dto.createdAt });

export const toHelp = (dto: { lang: string; faqs: { question: string; answer: string }[] }): HelpContent => ({
  lang: dto.lang,
  faqs: dto.faqs.map((f) => ({ question: f.question, answer: f.answer })),
});

export const toAbout = (dto: {
  lang: string;
  description?: string | null;
  termsUrl?: string | null;
  privacyUrl?: string | null;
  supportEmail?: string | null;
}): AboutContent => ({
  lang: dto.lang,
  description: dto.description ?? null,
  termsUrl: dto.termsUrl ?? null,
  privacyUrl: dto.privacyUrl ?? null,
  supportEmail: dto.supportEmail ?? null,
});
