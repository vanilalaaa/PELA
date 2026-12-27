import settingsFixture from '@pela/fixtures/mock/settings.json';
import type { Schemas } from '@pela/api-contract';
import { fail, intParam, noContent, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';

/**
 * `/settings/*`, `/notifications*`, `/devices/*`, `/app-rating`, `/app-reports` của server giả (UC-27, UC-28, UC-31). Hộp thư luôn có
 * dù tắt công tắc loại đó (ADR 0009); báo lỗi idempotent theo `reportId`.
 */

export const SETTINGS_SCENARIOS = {
  notificationsEmpty: 'notifications.empty',
  notificationsLoadFailed: 'notifications.loadFailed',
  ratingFailed: 'rating.failed',
  appReportFailed: 'appReport.failed',
} as const;

const SCENARIO_DESCRIPTIONS: Record<string, string> = {
  [SETTINGS_SCENARIOS.notificationsEmpty]: 'Hộp thư thông báo trống',
  [SETTINGS_SCENARIOS.notificationsLoadFailed]: 'Hộp thư thông báo: tải lỗi (500)',
  [SETTINGS_SCENARIOS.ratingFailed]: 'Đánh giá app: gửi lỗi (500)',
  [SETTINGS_SCENARIOS.appReportFailed]: 'Báo lỗi ứng dụng: gửi lỗi (500)',
};

type Settings = Schemas['NotificationSettings'];
type Item = (typeof settingsFixture.notifications)[number];

interface SettingsState {
  preference: Settings;
  readAt: Record<string, string>;
  reports: Record<string, { userId: string; createdAt: string }>;
  /** Thiết bị nhận push (`PUT /devices/{deviceId}`); server giả không gửi push. */
  devices: Record<string, { userId: string; platform: string; pushToken: string | null }>;
}

const REMIND_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const BOOLEAN_FIELDS = ['masterEnabled', 'dailyReminder', 'streakAtRisk', 'newContent', 'friendRequest', 'friendOvertake', 'writingFeedback'] as const;
const CATEGORIES = new Set(['bug', 'wrong_content', 'suggestion', 'other']);
const REPORT_MAX = 1000;
const COMMENT_MAX = 500;

/**
 * `lang` của trợ giúp và giới thiệu: backend nhận mọi chuỗi, giá trị khác `en` dùng tiếng Việt (không 422 dù openapi khai
 * enum vi|en; ghi ở API-80).
 */
const langOf = (raw: string | null): 'vi' | 'en' => (raw === 'en' ? 'en' : 'vi');

export function registerSettingsHandlers(server: FakeServer): void {
  const state = server.slice<SettingsState>('settings', () => ({
    preference: { ...settingsFixture.preference },
    readAt: {},
    reports: {},
    devices: {},
  }));
  for (const [id, description] of Object.entries(SCENARIO_DESCRIPTIONS)) server.defineScenario({ id, description });

  const withRead = (item: Item, readAt: Record<string, string>) => ({ ...item, readAt: readAt[item.notificationId] ?? item.readAt });
  const sorted = () => [...settingsFixture.notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  server.on('GET /settings/notifications', () => reply(200, state.get().preference));

  server.on('PATCH /settings/notifications', (req) => {
    const body = (req.body ?? {}) as Partial<Settings>;
    const next = { ...state.get().preference };
    for (const key of BOOLEAN_FIELDS) {
      const value = body[key];
      if (value === undefined) continue;
      if (typeof value !== 'boolean') return fail(422, 'VALIDATION_FAILED');
      next[key] = value;
    }
    if (body.remindTime !== undefined) {
      if (typeof body.remindTime !== 'string' || !REMIND_TIME.test(body.remindTime)) return fail(422, 'VALIDATION_FAILED');
      next.remindTime = body.remindTime;
    }
    state.set({ ...state.get(), preference: next });
    return reply(200, next);
  });

  // Thiết bị đã gắn tài khoản khác thì chuyển sang người gọi (openapi registerDevice).
  server.on('PUT /devices/{deviceId}', (req) => {
    const deviceId = req.params.deviceId ?? '';
    const body = (req.body ?? {}) as { platform?: unknown; pushToken?: unknown };
    const tokenOk = body.pushToken === undefined || body.pushToken === null || (typeof body.pushToken === 'string' && body.pushToken.length <= 512);
    if (deviceId.length < 1 || deviceId.length > 100 || (body.platform !== 'android' && body.platform !== 'ios') || !tokenOk) {
      return fail(422, 'VALIDATION_FAILED');
    }
    const pushToken = typeof body.pushToken === 'string' ? body.pushToken : null;
    state.set({ ...state.get(), devices: { ...state.get().devices, [deviceId]: { userId: req.userId!, platform: body.platform, pushToken } } });
    return noContent(204);
  });

  // Thiết bị không thuộc người gọi thì không làm gì.
  server.on('DELETE /devices/{deviceId}', (req) => {
    const deviceId = req.params.deviceId ?? '';
    const devices = { ...state.get().devices };
    if (devices[deviceId]?.userId === req.userId) {
      delete devices[deviceId];
      state.set({ ...state.get(), devices });
    }
    return noContent(204);
  });

  server.on('GET /notifications', (req) => {
    if (server.isScenario(SETTINGS_SCENARIOS.notificationsLoadFailed)) return fail(500, 'INTERNAL_ERROR');
    const page = intParam(req.query, 'page', 1);
    if (page instanceof Response) return page;
    const limit = intParam(req.query, 'limit', 20);
    if (limit instanceof Response) return limit;
    if (page < 1) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'page', message: 'page must be >= 1' }] });
    if (limit < 1 || limit > 100) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'limit', message: 'limit must be in 1..100' }] });
    const all = server.isScenario(SETTINGS_SCENARIOS.notificationsEmpty) ? [] : sorted().map((i) => withRead(i, state.get().readAt));
    return reply(200, {
      items: all.slice((page - 1) * limit, page * limit),
      page,
      limit,
      total: all.length,
      unreadCount: all.filter((i) => !i.readAt).length,
    });
  });

  server.on('POST /notifications/read', (req) => {
    const body = (req.body ?? {}) as { notificationIds?: string[]; all?: boolean };
    const known = new Set(settingsFixture.notifications.map((n) => n.notificationId));
    const ids = body.all === true ? [...known] : (body.notificationIds ?? []);
    if (!Array.isArray(ids) || ids.length > 100) return fail(422, 'VALIDATION_FAILED');
    const readAt = { ...state.get().readAt };
    const now = new Date(server.now()).toISOString();
    for (const id of ids) if (known.has(id)) readAt[id] ??= now;
    state.set({ ...state.get(), readAt });
    const unread = sorted().filter((i) => !withRead(i, readAt).readAt).length;
    return reply(200, { unreadCount: server.isScenario(SETTINGS_SCENARIOS.notificationsEmpty) ? 0 : unread });
  });

  server.on('POST /app-rating', (req) => {
    if (server.isScenario(SETTINGS_SCENARIOS.ratingFailed)) return fail(500, 'INTERNAL_ERROR');
    const body = (req.body ?? {}) as { stars?: unknown; comment?: unknown };
    const comment = body.comment ?? null;
    if (!Number.isInteger(body.stars) || (body.stars as number) < 1 || (body.stars as number) > 5) return fail(422, 'VALIDATION_FAILED');
    if (comment !== null && (typeof comment !== 'string' || comment.length > COMMENT_MAX)) return fail(422, 'VALIDATION_FAILED');
    return reply(201, { ratingId: server.nextId('f8000001') });
  });

  server.on('POST /app-reports', (req) => {
    if (server.isScenario(SETTINGS_SCENARIOS.appReportFailed)) return fail(500, 'INTERNAL_ERROR');
    const body = (req.body ?? {}) as Partial<Schemas['AppReportRequest']>;
    if (typeof body.reportId !== 'string' || !CATEGORIES.has(String(body.category)) || (body.source !== 'settings' && body.source !== 'shake')) {
      return fail(422, 'VALIDATION_FAILED');
    }
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (message.length === 0 || message.length > REPORT_MAX) return fail(422, 'VALIDATION_FAILED');
    const existing = state.get().reports[body.reportId];
    if (existing && existing.userId !== req.userId) return fail(409, 'REPORT_ID_CONFLICT');
    const createdAt = existing?.createdAt ?? new Date(server.now()).toISOString();
    if (!existing) state.set({ ...state.get(), reports: { ...state.get().reports, [body.reportId]: { userId: req.userId!, createdAt } } });
    // Gửi lại cùng reportId trả báo cáo cũ (200), openapi /app-reports.
    return reply(200, { reportId: body.reportId, status: 'open', createdAt });
  });

  server.on('GET /settings/help', (req) => {
    const lang = langOf(req.query.get('lang'));
    return reply(200, { lang, faqs: settingsFixture.help[lang] });
  });

  server.on('GET /settings/about', (req) => {
    const lang = langOf(req.query.get('lang'));
    return reply(200, { lang, ...settingsFixture.about[lang] });
  });
}
