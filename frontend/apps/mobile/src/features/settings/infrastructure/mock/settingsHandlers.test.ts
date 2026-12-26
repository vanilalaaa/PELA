import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { createApiSettingsRepository } from '../ApiSettingsRepository';
import { SETTINGS_SCENARIOS, registerSettingsHandlers } from './settingsHandlers';

const ME = '6f1c2a3b-0000-4000-8000-000000000001';

async function setup() {
  const server = createFakeServer({ now: () => Date.parse('2026-12-18T03:00:00Z') });
  registerSettingsHandlers(server);
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { server, repo: createApiSettingsRepository(client) };
}

const report = (over: Record<string, unknown> = {}) => ({
  reportId: '11111111-1111-4111-8111-111111111111',
  category: 'bug' as const,
  message: 'Màn hình bị treo',
  source: 'settings' as const,
  context: { screen: 'Settings', appVersion: '1.0.0' },
  questionId: null,
  clipId: null,
  ...over,
});

describe('server giả Settings', () => {
  it('cài đặt thông báo: đủ 8 trường, mặc định 20:00', async () => {
    const { repo } = await setup();
    const pref = await repo.getNotificationPreference();
    expect(Object.keys(pref).sort()).toEqual(
      ['dailyReminder', 'friendOvertake', 'friendRequest', 'masterEnabled', 'newContent', 'remindTime', 'streakAtRisk', 'writingFeedback'],
    );
    expect(pref.remindTime).toBe('20:00');
  });

  it('PATCH chỉ đổi trường gửi lên; giờ sai bị 422', async () => {
    const { repo } = await setup();
    const next = await repo.updateNotificationPreference({ masterEnabled: false, remindTime: '07:30' });
    expect(next).toMatchObject({ masterEnabled: false, remindTime: '07:30', dailyReminder: true });
    expect((await repo.getNotificationPreference()).masterEnabled).toBe(false);
    await expect(repo.updateNotificationPreference({ remindTime: '24:00' })).rejects.toMatchObject({ status: 422 });
  });

  it('hộp thư: mới nhất trước, phân trang, đánh dấu đã đọc giảm số chưa đọc', async () => {
    const { repo } = await setup();
    const first = await repo.listNotifications(1, 4);
    expect(first.items).toHaveLength(4);
    expect(first.total).toBe(6);
    expect(first.unreadCount).toBe(3);
    const dates = first.items.map((i) => i.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
    expect((await repo.listNotifications(2, 4)).items).toHaveLength(2);
    expect(await repo.markNotificationsRead({ ids: [first.items[0]!.notificationId] })).toBe(2);
    expect(await repo.markNotificationsRead({ all: true })).toBe(0);
    expect((await repo.listNotifications(1, 20)).unreadCount).toBe(0);
  });

  it('hộp thư vẫn có thông báo khi tắt công tắc chính (UC-27 A1)', async () => {
    const { repo } = await setup();
    await repo.updateNotificationPreference({ masterEnabled: false });
    expect((await repo.listNotifications(1, 20)).total).toBe(6);
  });

  it('kịch bản: hộp thư trống và tải lỗi', async () => {
    const { server, repo } = await setup();
    server.setScenario(SETTINGS_SCENARIOS.notificationsEmpty, true);
    expect(await repo.listNotifications(1, 20)).toMatchObject({ items: [], total: 0, unreadCount: 0 });
    server.setScenario(SETTINGS_SCENARIOS.notificationsEmpty, false);
    server.setScenario(SETTINGS_SCENARIOS.notificationsLoadFailed, true);
    await expect(repo.listNotifications(1, 20)).rejects.toMatchObject({ status: 500 });
  });

  it('đánh giá: 1–5 sao, góp ý ≤ 500; kịch bản gửi lỗi', async () => {
    const { server, repo } = await setup();
    expect((await repo.rateApp({ stars: 5, comment: null, appVersion: '1.0.0' })).ratingId).toMatch(/^f8000001-/);
    await expect(repo.rateApp({ stars: 0, comment: null, appVersion: null })).rejects.toMatchObject({ status: 422 });
    await expect(repo.rateApp({ stars: 2, comment: 'a'.repeat(501), appVersion: null })).rejects.toMatchObject({ status: 422 });
    server.setScenario(SETTINGS_SCENARIOS.ratingFailed, true);
    await expect(repo.rateApp({ stars: 3, comment: null, appVersion: null })).rejects.toMatchObject({ status: 500 });
  });

  it('báo lỗi: gửi lại cùng reportId trả báo cáo cũ; nội dung rỗng hoặc quá dài bị 422; kịch bản gửi lỗi', async () => {
    const { server, repo } = await setup();
    const first = await repo.reportProblem(report());
    const again = await repo.reportProblem(report());
    expect(again).toEqual(first);
    expect(first.status).toBe('open');
    await expect(repo.reportProblem(report({ message: '   ' }))).rejects.toMatchObject({ status: 422 });
    await expect(repo.reportProblem(report({ message: 'a'.repeat(1001) }))).rejects.toMatchObject({ status: 422 });
    server.setScenario(SETTINGS_SCENARIOS.appReportFailed, true);
    await expect(repo.reportProblem(report({ reportId: '22222222-2222-4222-8222-222222222222' }))).rejects.toMatchObject({ status: 500 });
  });

  it('trợ giúp và giới thiệu theo ngôn ngữ; liên kết chưa có là null', async () => {
    const { repo } = await setup();
    expect((await repo.getHelp('vi')).faqs.length).toBeGreaterThan(1);
    const about = await repo.getAbout('en');
    expect(about).toMatchObject({ lang: 'en', termsUrl: null, privacyUrl: null, supportEmail: null });
    expect((await repo.getAbout('vi')).termsUrl).not.toBeNull();
  });

  it('thiết bị: PUT lưu token, sai platform bị 422, DELETE không lỗi kể cả khi chưa đăng ký', async () => {
    const { repo } = await setup();
    await expect(repo.registerDevice('dev-1', { platform: 'android', pushToken: 'tok' })).resolves.toBeUndefined();
    await expect(repo.registerDevice('dev-1', { platform: 'android', pushToken: null })).resolves.toBeUndefined();
    await expect(repo.registerDevice('dev-1', { platform: 'web' as never, pushToken: null })).rejects.toMatchObject({ status: 422 });
    await expect(repo.unregisterDevice('dev-1')).resolves.toBeUndefined();
    await expect(repo.unregisterDevice('dev-2')).resolves.toBeUndefined();
  });
});
