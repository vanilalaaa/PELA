import { describeNotification, type NotificationContent, type NotificationTarget } from './notificationContent';
import type { AppNotification } from './types';

/**
 * Thông báo đẩy (UC-27, CI-2, SI-4; ADR 0009 §6–7). Backend gửi FCM data-only: `type`, `notificationId` (thông báo có trong
 * hộp thư), `actorName` (loại có người gửi), `localDate` (nhắc học, sắp mất streak: chỉ push, không vào hộp thư). App tự dựng
 * chữ theo ngôn ngữ máy và hiện thông báo; chạm thì mở màn theo bảng FLOW-12.
 */

export type PushPermission = 'granted' | 'denied' | 'undetermined';
export type PushPlatform = 'android' | 'ios';

/**
 * Đổi trạng thái quyền của hệ điều hành. Android 13+ báo `denied` cả khi app chưa hỏi lần nào, chỉ khác ở `canAskAgain`;
 * nên còn hỏi được thì coi là `undetermined`, chỉ `denied` khi hệ điều hành không cho hỏi nữa.
 */
export function toPushPermission(status: { granted: boolean; canAskAgain: boolean }): PushPermission {
  if (status.granted) return 'granted';
  return status.canAskAgain ? 'undetermined' : 'denied';
}

/** Dịch vụ đẩy của hệ điều hành (FCM trên Android). */
export interface PushPort {
  /** null: nền tảng chưa hỗ trợ push (iOS chưa cấu hình, GAP-134). */
  readonly platform: PushPlatform | null;
  getPermission(): Promise<PushPermission>;
  requestPermission(): Promise<PushPermission>;
  /** Token FCM/APNs; không lấy được (thiếu Firebase, máy không có Google Play Services) thì null. */
  getToken(): Promise<string | null>;
  /** Token đổi khi app đang chạy (FCM xoay token). Trả hàm hủy nghe. */
  onTokenChange(listener: (token: string) => void): () => void;
  /** Người dùng chạm một thông báo (kể cả lần chạm mở app từ trạng thái tắt); nhận dữ liệu gốc. Trả hàm hủy nghe. */
  onOpen(listener: (data: unknown) => void): () => void;
  /** Một thông báo hiện ra khi app đang mở; nhận dữ liệu gốc. Trả hàm hủy nghe. */
  onReceive(listener: (data: unknown) => void): () => void;
  /** Xóa mọi thông báo của app đang nằm trên khay. */
  dismissAll(): Promise<void>;
}

/** `PUT/DELETE /devices/{deviceId}`. */
export interface DeviceRegistry {
  registerDevice(deviceId: string, input: { platform: PushPlatform; pushToken: string | null }): Promise<void>;
  unregisterDevice(deviceId: string): Promise<void>;
}

/** Đã hỏi quyền thông báo trên máy này chưa (hỏi một lần, sau onboarding, ở Home). */
export interface PushAskedFlag {
  wasAsked(): Promise<boolean>;
  markAsked(): Promise<void>;
}

export type PushKind = 'daily_reminder' | 'streak_at_risk' | NotificationContent['kind'];

export interface PushMessage {
  kind: PushKind;
  /** Tên người gửi (`actorName`); null thì màn dùng chữ "một người bạn". */
  name: string | null;
  /** Id trong hộp thư; null với nhắc học, sắp mất streak. */
  notificationId: string | null;
  /** Mốc trùng lặp: cùng khóa thì thông báo mới thay thông báo cũ trên khay. */
  key: string;
  /** Đích khi chạm (FLOW-12). Chấm xong bài viết cần tra hộp thư để có submissionId, xem `PushUseCases.targetOf`. */
  target: NotificationTarget;
}

const INBOX: NotificationTarget = { route: 'NotificationInbox', params: undefined };

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/**
 * Lấy cặp khóa/giá trị chuỗi từ dữ liệu FCM. Tùy trạng thái app, expo-notifications đưa dữ liệu dưới dạng trường phẳng hoặc
 * chuỗi JSON `dataString`; thông báo app tự hiện mang lại đúng bản đã lấy.
 */
export function parsePushData(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  let merged: Record<string, unknown> = source;
  const json = str(source.dataString);
  if (json) {
    try {
      const parsed: unknown = JSON.parse(json);
      if (parsed && typeof parsed === 'object') merged = { ...source, ...(parsed as Record<string, unknown>) };
    } catch {
      // dataString hỏng: dùng các trường phẳng.
    }
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(merged)) if (k !== 'dataString' && typeof v === 'string') out[k] = v;
  return out;
}

/** Dựng thông báo từ dữ liệu FCM; thiếu `type` thì null (không hiện gì). Loại lạ hiện nội dung chung, chạm mở hộp thư. */
export function describePush(data: Record<string, string>): PushMessage | null {
  const type = str(data.type);
  if (!type) return null;
  const notificationId = str(data.notificationId);
  const name = str(data.actorName);
  const key = notificationId ?? `${type}:${str(data.localDate) ?? ''}`;
  const base = { name, notificationId, key };
  switch (type) {
    case 'daily_reminder':
      return { ...base, kind: 'daily_reminder', target: { route: 'ChallengeSession', params: { type: 'daily' } } };
    case 'streak_at_risk':
      return { ...base, kind: 'streak_at_risk', target: { route: 'Streak', params: undefined } };
    case 'writing_graded':
      return { ...base, kind: 'writing_graded', target: INBOX };
    default: {
      // Loại có trong hộp thư: dùng chung đích với hộp thư (push không có payload, nên đích không cần id).
      const inbox = describeNotification({ type, payload: {}, actor: null });
      return { ...base, kind: inbox.kind, target: inbox.target ?? INBOX };
    }
  }
}

export interface PushUseCases {
  readonly supported: boolean;
  permission(): Promise<PushPermission>;
  /**
   * Gửi thiết bị và push token (null khi chưa cấp quyền) cho tài khoản đang đăng nhập (`PUT /devices/{deviceId}`). Không gửi
   * lại khi giá trị không đổi trong lần chạy này. Lỗi mạng bỏ qua; lần mở app, về lại app hoặc token đổi sẽ gửi lại.
   */
  syncDevice(userId: string, token?: string): Promise<void>;
  /** Hỏi quyền thông báo một lần trên máy này rồi gửi lại thiết bị. Đã hỏi rồi thì chỉ trả trạng thái hiện tại. */
  askPermissionOnce(userId: string): Promise<PushPermission>;
  /**
   * Gọi trước khi đăng xuất (còn token phiên): server thôi gửi push về máy này, rồi xóa thông báo của tài khoản này trên khay.
   * Từ lúc gọi tới `reopen()` (lần đăng nhập sau) không gửi thiết bị nữa, để máy không bị gắn lại vào tài khoản đang đăng xuất.
   * Chờ server tối đa `UNREGISTER_TIMEOUT_MS`; lỗi bỏ qua.
   */
  unregister(): Promise<void>;
  /** Đăng nhập xong: cho gửi thiết bị lại. */
  reopen(): void;
  /**
   * Push vừa đến: thông báo cần hiện, hoặc null khi dữ liệu không phải của PELA hay máy không còn phiên đăng nhập (đã đăng xuất,
   * phiên hết hạn) để không hiện thông báo của tài khoản cũ khi server chưa kịp bỏ thiết bị.
   */
  messageToShow(data: unknown): Promise<PushMessage | null>;
  /** Đích khi chạm. Chấm xong bài viết: tra hộp thư theo `notificationId` để mở thẳng kết quả; không thấy thì mở hộp thư. */
  targetOf(message: PushMessage): Promise<NotificationTarget>;
  onTokenChange(listener: (token: string) => void): () => void;
  /**
   * Chạm thông báo có trong hộp thư thì đánh dấu đã đọc (`POST /notifications/read`, như chạm trong hộp thư). Nhắc học, sắp mất
   * streak không có trong hộp thư nên bỏ qua. Lỗi mạng bỏ qua: thông báo vẫn chưa đọc trong hộp thư.
   */
  markOpened(message: PushMessage): Promise<void>;
  /** Chạm thông báo của PELA: nhận thông báo đã dựng lại từ dữ liệu; dữ liệu lạ (không có `type`) bỏ qua. */
  onOpen(listener: (message: PushMessage) => void): () => void;
  /**
   * Thông báo có trong hộp thư vừa đến khi app đang mở (để màn đang hiện lấy lại số chưa đọc). Nhắc học, sắp mất streak không
   * có trong hộp thư nên bỏ qua.
   */
  onInboxPush(listener: (message: PushMessage) => void): () => void;
}

export interface PushDeps {
  push: PushPort;
  devices: DeviceRegistry;
  deviceId: { get(): Promise<string> };
  asked: PushAskedFlag;
  /** Trang đầu hộp thư (mới nhất trước), dùng để tìm thông báo vừa chạm. */
  recentNotifications(): Promise<AppNotification[]>;
  markRead(ids: string[]): Promise<unknown>;
  /** Máy còn token phiên đăng nhập. */
  hasSession(): Promise<boolean>;
  /** Chờ `ms` (test thay bằng bản giả). */
  wait?: (ms: number) => Promise<void>;
}

/** Đăng xuất chờ server bỏ thiết bị tối đa bao lâu, để mạng yếu không làm đăng xuất treo. */
export const UNREGISTER_TIMEOUT_MS = 3000;

export function createPushUseCases({
  push,
  devices,
  deviceId,
  asked,
  recentNotifications,
  markRead,
  hasSession,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: PushDeps): PushUseCases {
  const platform = push.platform;
  /** Đang đăng xuất hoặc đã đăng xuất: không gửi thiết bị tới lần đăng nhập sau. */
  let closed = false;
  let sent: { userId: string; token: string | null } | null = null;
  /** Tăng mỗi lần hủy đăng ký: lần gửi đang chờ của phiên trước không gắn lại máy vào tài khoản vừa đăng xuất. */
  let generation = 0;

  /** Hàng gửi PUT/DELETE: hủy đăng ký chờ lần gửi trước xong rồi mới DELETE; lần đăng nhập sau chờ DELETE xong mới PUT. */
  let inflight: Promise<void> = Promise.resolve();

  const send = async (target: PushPlatform, userId: string, token: string | undefined, gen: number) => {
    try {
      const granted = (await push.getPermission()) === 'granted';
      const pushToken = granted ? (token ?? (await push.getToken())) : null;
      if (closed || gen !== generation) return;
      if (sent && sent.userId === userId && sent.token === pushToken) return;
      await devices.registerDevice(await deviceId.get(), { platform: target, pushToken });
      if (gen === generation) sent = { userId, token: pushToken };
    } catch {
      // Gửi lại ở lần sau (mở app, về lại app, token đổi).
    }
  };

  const syncDevice = (userId: string, token?: string): Promise<void> => {
    const target = platform;
    if (!target || closed) return Promise.resolve();
    const gen = generation;
    // Tuần tự: lần sau thấy `sent` của lần trước nên không gửi trùng.
    inflight = inflight.then(() => send(target, userId, token, gen));
    return inflight;
  };

  return {
    supported: platform !== null,
    permission: () => (platform ? push.getPermission().catch(() => 'undetermined' as const) : Promise.resolve('undetermined' as const)),
    syncDevice,
    async askPermissionOnce(userId) {
      if (!platform) return 'undetermined';
      try {
        let status = await push.getPermission();
        if (!(await asked.wasAsked())) {
          if (status === 'undetermined') status = await push.requestPermission();
          await asked.markAsked();
        }
        await syncDevice(userId);
        return status;
      } catch {
        return 'undetermined';
      }
    },
    async unregister() {
      if (!platform) return;
      closed = true;
      generation += 1;
      sent = null;
      // Quá hạn mà DELETE chưa bắt đầu thì bỏ: token phiên sắp bị xóa nên gửi sau đó cũng bị từ chối.
      let late = false;
      const removing = inflight.then(async () => {
        if (late) return;
        try {
          await devices.unregisterDevice(await deviceId.get());
        } catch {
          // Không chặn đăng xuất; máy đăng nhập tài khoản khác thì PUT chuyển thiết bị sang người đó, và push của tài khoản cũ
          // không hiện vì máy không còn phiên (messageToShow).
        }
      });
      inflight = removing;
      await Promise.race([
        removing,
        wait(UNREGISTER_TIMEOUT_MS).then(() => {
          late = true;
        }),
      ]);
      // Thông báo trên khay có tên bạn bè, nội dung của tài khoản này: người dùng sau không được thấy.
      await push.dismissAll().catch(() => undefined);
    },
    reopen() {
      closed = false;
    },
    async messageToShow(data) {
      const message = describePush(parsePushData(data));
      if (!message) return null;
      try {
        return (await hasSession()) ? message : null;
      } catch {
        return null;
      }
    },
    async targetOf(message) {
      if (message.kind !== 'writing_graded' || !message.notificationId) return message.target;
      try {
        const found = (await recentNotifications()).find((n) => n.notificationId === message.notificationId);
        return (found && describeNotification(found).target) ?? INBOX;
      } catch {
        return INBOX;
      }
    },
    async markOpened(message) {
      if (!message.notificationId) return;
      try {
        await markRead([message.notificationId]);
      } catch {
        // Vẫn chưa đọc trong hộp thư; người dùng tự đánh dấu ở đó.
      }
    },
    onTokenChange: (listener) => (platform ? push.onTokenChange(listener) : () => undefined),
    onOpen: (listener) =>
      platform
        ? push.onOpen((data) => {
            const message = describePush(parsePushData(data));
            if (message) listener(message);
          })
        : () => undefined,
    onInboxPush: (listener) =>
      platform
        ? push.onReceive((data) => {
            const message = describePush(parsePushData(data));
            if (message?.notificationId) listener(message);
          })
        : () => undefined,
  };
}

/** Push làm đổi danh sách bạn bè hoặc lời mời (màn Bạn bè đang mở thì tải lại). */
export function affectsFriends(message: PushMessage): boolean {
  return message.kind === 'friend_request' || message.kind === 'friend_accepted';
}

export type Translate = (key: string, params?: Record<string, string>) => string;

/**
 * Chữ của thông báo đẩy theo ngôn ngữ app. Loại có trong hộp thư dùng chung câu với hộp thư (`settings.inbox.type.*`); push
 * không có cấp độ nên dùng bản không cấp. Nhắc học và sắp mất streak có tiêu đề và dòng phụ riêng (`push.*`).
 */
export function pushText(message: PushMessage, t: Translate): { title: string; body: string | null } {
  switch (message.kind) {
    case 'daily_reminder':
    case 'streak_at_risk':
      return { title: t(`push.${message.kind}.title`), body: t(`push.${message.kind}.body`) };
    case 'new_content':
    case 'level_completed':
      return { title: t(`settings.inbox.type.${message.kind}_nolevel`), body: null };
    default:
      return { title: t(`settings.inbox.type.${message.kind}`, { name: message.name ?? t('settings.inbox.someone') }), body: null };
  }
}
