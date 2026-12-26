import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { initI18n } from '../../core/infrastructure/i18n';
import { describePush, parsePushData, pushText } from '../../features/settings/application/push';
import { presentPush, showPushWhileForeground } from '../../features/settings/infrastructure/ExpoPush';

/**
 * Nhận FCM data-only (ADR 0009 §7) khi app mở, ở nền hoặc đã tắt (headless), rồi hiện thông báo trên khay. Phải định nghĩa
 * và đăng ký ở phạm vi module được nạp sớm (`index.ts`): khi app đã tắt, hệ điều hành chỉ chạy bundle tới đây.
 */
export const PUSH_TASK = 'pela-push-received';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(PUSH_TASK, async ({ data, error }) => {
  // Lần chạm thông báo cũng tới đây trên Android; việc mở màn do usePushNotifications lo.
  if (error || !data || 'actionIdentifier' in data) return;
  // Tùy phiên bản và trạng thái app, các trường nằm trong `data` hoặc ở ngay cấp trên; lấy cả hai.
  const fields = { ...parsePushData(data), ...parsePushData(data.data) };
  const message = describePush(fields);
  if (!message) return;
  const i18n = initI18n();
  const t = (key: string, params?: Record<string, string>) => i18n.t(key, params);
  try {
    await presentPush(message, fields, { ...pushText(message, t), channel: t('push.channel') });
  } catch {
    // Không hiện được (thiếu quyền): bỏ qua, thông báo vẫn có trong hộp thư nếu là loại có hộp thư.
  }
});

showPushWhileForeground();
void Notifications.registerTaskAsync(PUSH_TASK).catch(() => undefined);
