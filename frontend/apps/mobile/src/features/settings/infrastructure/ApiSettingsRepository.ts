import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { SettingsRepository } from '../application/SettingsRepository';
import { toAbout, toHelp, toNotificationPage, toNotificationPreference, toReceipt } from './settingsMappers';

export function createApiSettingsRepository(client: PelaClient): SettingsRepository {
  return {
    getNotificationPreference: () => call(async () => toNotificationPreference(unwrap(await client.GET('/settings/notifications')))),
    updateNotificationPreference: (patch) =>
      call(async () => toNotificationPreference(unwrap(await client.PATCH('/settings/notifications', { body: patch })))),
    listNotifications: (page, limit) =>
      call(async () => toNotificationPage(unwrap(await client.GET('/notifications', { params: { query: { page, limit } } })))),
    markNotificationsRead: (target) =>
      call(async () => {
        const body = 'all' in target ? { all: true } : { notificationIds: target.ids };
        return unwrap(await client.POST('/notifications/read', { body })).unreadCount;
      }),
    rateApp: (input) =>
      call(async () => {
        const { ratingId } = unwrap(await client.POST('/app-rating', { body: { stars: input.stars, comment: input.comment, appVersion: input.appVersion } }));
        return { ratingId };
      }),
    reportProblem: (input) => call(async () => toReceipt(unwrap(await client.POST('/app-reports', { body: input })))),
    getHelp: (lang) => call(async () => toHelp(unwrap(await client.GET('/settings/help', { params: { query: { lang: toLang(lang) } } })))),
    registerDevice: (deviceId, input) =>
      call(async () => {
        unwrap(await client.PUT('/devices/{deviceId}', { params: { path: { deviceId } }, body: input }));
      }),
    unregisterDevice: (deviceId) =>
      call(async () => {
        unwrap(await client.DELETE('/devices/{deviceId}', { params: { path: { deviceId } } }));
      }),
    getAbout: (lang) => call(async () => toAbout(unwrap(await client.GET('/settings/about', { params: { query: { lang: toLang(lang) } } })))),
  };
}

const toLang = (lang: string): 'vi' | 'en' => (lang === 'en' ? 'en' : 'vi');
