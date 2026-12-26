import * as Notifications from 'expo-notifications';
import { toPushPermission, type PushMessage, type PushPermission, type PushPlatform, type PushPort } from '../application/push';

/** Kênh Android của mọi thông báo PELA (Android 8+ bắt buộc có kênh). */
export const PUSH_CHANNEL_ID = 'default';

const toPermission = (status: Notifications.NotificationPermissionsStatus): PushPermission => toPushPermission(status);

/**
 * Push qua expo-notifications. Android dùng FCM (token thiết bị, không qua dịch vụ push của Expo); iOS chưa cấu hình
 * APNs (GAP-134) nên `platform` null và app không đăng ký push.
 */
export function createExpoPushPort(os: string): PushPort {
  const platform: PushPlatform | null = os === 'android' ? 'android' : null;
  return {
    platform,
    getPermission: async () => toPermission(await Notifications.getPermissionsAsync()),
    requestPermission: async () => toPermission(await Notifications.requestPermissionsAsync()),
    async getToken() {
      try {
        const token = await Notifications.getDevicePushTokenAsync();
        return typeof token.data === 'string' && token.data.length > 0 ? token.data : null;
      } catch {
        // Thiếu google-services.json, máy không có Google Play Services.
        return null;
      }
    },
    onTokenChange(listener) {
      const sub = Notifications.addPushTokenListener((token) => {
        if (typeof token.data === 'string' && token.data.length > 0) listener(token.data);
      });
      return () => sub.remove();
    },
    onOpen: subscribePushTaps,
    onReceive(listener) {
      const sub = Notifications.addNotificationReceivedListener((n) => listener(n.request.content.data));
      return () => sub.remove();
    },
    dismissAll: () => Notifications.dismissAllNotificationsAsync(),
  };
}

/** Thông báo app tự hiện vẫn hiện khi app đang mở (FCM data-only không tự hiện). */
export function showPushWhileForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/**
 * Hiện một thông báo trên khay từ dữ liệu FCM. `identifier` là khóa của thông báo: FCM gửi lại cùng thông báo thì thay bản cũ.
 * Dữ liệu gốc đi kèm để khi chạm dựng lại được đích.
 */
export async function presentPush(message: PushMessage, data: Record<string, string>, text: { title: string; body: string | null; channel: string }): Promise<void> {
  await Notifications.setNotificationChannelAsync(PUSH_CHANNEL_ID, {
    name: text.channel,
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.scheduleNotificationAsync({
    identifier: message.key,
    content: { title: text.title, ...(text.body ? { body: text.body } : {}), data },
    trigger: { channelId: PUSH_CHANNEL_ID },
  });
}

/**
 * Nghe lần chạm thông báo, kể cả lần chạm đã mở app từ trạng thái tắt. Mỗi thông báo chỉ báo một lần.
 * Trả hàm hủy nghe.
 */
function subscribePushTaps(listener: (data: unknown) => void): () => void {
  const handled = new Set<string>();
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (handled.has(id)) return;
    handled.add(id);
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    listener(response.notification.request.content.data);
  };
  let active = true;
  void Notifications.getLastNotificationResponseAsync()
    .then((r) => {
      if (active) handle(r);
    })
    .catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => {
    active = false;
    sub.remove();
  };
}
