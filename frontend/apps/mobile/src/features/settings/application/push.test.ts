import { describe, expect, it, vi } from 'vitest';
import { affectsFriends, createPushUseCases, describePush, parsePushData, pushText, toPushPermission, type PushDeps, type PushPermission } from './push';
import type { AppNotification } from './types';

function setup(
  opts: { permission?: PushPermission; afterRequest?: PushPermission; token?: string | null; asked?: boolean; platform?: 'android' | null; session?: boolean } = {},
) {
  let session = opts.session ?? true;
  // Hẹn giờ giả: test tự cho hết hạn bằng `expire()`.
  const timers: (() => void)[] = [];
  let permission = opts.permission ?? 'granted';
  let asked = opts.asked ?? false;
  const registerDevice = vi.fn(async () => undefined);
  const unregisterDevice = vi.fn(async () => undefined);
  const markRead = vi.fn(async (_ids: string[]) => 0);
  const dismissAll = vi.fn(async () => undefined);
  const requestPermission = vi.fn(async () => {
    permission = opts.afterRequest ?? 'granted';
    return permission;
  });
  const inbox: AppNotification[] = [];
  let openListener: ((data: unknown) => void) | null = null;
  let receiveListener: ((data: unknown) => void) | null = null;
  const deps: PushDeps = {
    push: {
      platform: opts.platform === undefined ? 'android' : opts.platform,
      getPermission: async () => permission,
      requestPermission,
      getToken: async () => (opts.token === undefined ? 'tok-1' : opts.token),
      onTokenChange: () => () => undefined,
      onOpen: (listener) => {
        openListener = listener;
        return () => undefined;
      },
      onReceive: (listener) => {
        receiveListener = listener;
        return () => undefined;
      },
      dismissAll,
    },
    devices: { registerDevice, unregisterDevice },
    deviceId: { get: async () => 'dev-1' },
    asked: {
      wasAsked: async () => asked,
      markAsked: async () => {
        asked = true;
      },
    },
    recentNotifications: async () => inbox,
    markRead,
    hasSession: async () => session,
    wait: () => new Promise<void>((resolve) => timers.push(resolve)),
  };
  return {
    uc: createPushUseCases(deps),
    dismissAll,
    registerDevice,
    unregisterDevice,
    markRead,
    requestPermission,
    inbox,
    setPermission: (p: PushPermission) => {
      permission = p;
    },
    wasAsked: () => asked,
    tap: (data: unknown) => openListener?.(data),
    receive: (data: unknown) => receiveListener?.(data),
    setSession: (value: boolean) => {
      session = value;
    },
    expire: () => timers.splice(0).forEach((resolve) => resolve()),
  };
}

describe('dữ liệu FCM', () => {
  it('lấy trường phẳng và chuỗi dataString, bỏ giá trị không phải chuỗi', () => {
    expect(parsePushData({ type: 'badge_earned', n: 1 })).toEqual({ type: 'badge_earned' });
    expect(parsePushData({ dataString: '{"type":"friend_request","actorName":"Hà"}' })).toEqual({ type: 'friend_request', actorName: 'Hà' });
    expect(parsePushData({ dataString: '{hỏng', type: 'x' })).toEqual({ type: 'x' });
    expect(parsePushData(null)).toEqual({});
  });

  it('thiếu type thì không hiện gì', () => {
    expect(describePush({ notificationId: 'n1' })).toBeNull();
  });

  it('nhắc học không có notificationId: khóa theo loại và ngày để không hiện trùng', () => {
    const m = describePush({ type: 'daily_reminder', localDate: '2026-12-26' })!;
    expect(m).toMatchObject({ kind: 'daily_reminder', notificationId: null, key: 'daily_reminder:2026-12-26' });
  });

  it('loại có người gửi lấy actorName; loại lạ dùng nội dung chung, mở hộp thư', () => {
    expect(describePush({ type: 'friend_request', notificationId: 'n1', actorName: 'Hà' })).toMatchObject({ kind: 'friend_request', name: 'Hà', key: 'n1' });
    expect(describePush({ type: 'friend_request', notificationId: 'n1' })!.name).toBeNull();
    expect(describePush({ type: 'other', notificationId: 'n2' })).toMatchObject({ kind: 'generic', target: { route: 'NotificationInbox' } });
  });
});

describe('đăng ký thiết bị', () => {
  it('đã cấp quyền: gửi token; gửi lại cùng giá trị thì bỏ qua', async () => {
    const t = setup();
    await t.uc.syncDevice('u1');
    await t.uc.syncDevice('u1');
    expect(t.registerDevice).toHaveBeenCalledTimes(1);
    expect(t.registerDevice).toHaveBeenCalledWith('dev-1', { platform: 'android', pushToken: 'tok-1' });
  });

  it('chưa cấp quyền: gửi pushToken null; cấp quyền sau đó thì gửi token', async () => {
    const t = setup({ permission: 'denied' });
    await t.uc.syncDevice('u1');
    t.setPermission('granted');
    await t.uc.syncDevice('u1');
    expect(t.registerDevice.mock.calls.map((c) => (c as unknown[])[1])).toEqual([
      { platform: 'android', pushToken: null },
      { platform: 'android', pushToken: 'tok-1' },
    ]);
  });

  it('token đổi hoặc tài khoản khác: gửi lại', async () => {
    const t = setup();
    await t.uc.syncDevice('u1');
    await t.uc.syncDevice('u1', 'tok-2');
    await t.uc.syncDevice('u2', 'tok-2');
    expect(t.registerDevice).toHaveBeenCalledTimes(3);
  });

  it('gửi lỗi thì lần sau gửi lại, không ném lỗi', async () => {
    const t = setup();
    t.registerDevice.mockRejectedValueOnce(new Error('offline'));
    await expect(t.uc.syncDevice('u1')).resolves.toBeUndefined();
    await t.uc.syncDevice('u1');
    expect(t.registerDevice).toHaveBeenCalledTimes(2);
  });

  it('hủy đăng ký khi đăng xuất; lần gửi đang chờ của phiên cũ không gắn lại máy', async () => {
    const t = setup();
    let release!: () => void;
    t.registerDevice.mockImplementationOnce(() => new Promise<undefined>((r) => (release = () => r(undefined))));
    const pending = t.uc.syncDevice('u1');
    await vi.waitFor(() => expect(t.registerDevice).toHaveBeenCalledTimes(1));
    const loggingOut = t.uc.unregister();
    await Promise.resolve();
    // PUT chưa xong thì chưa DELETE: DELETE tới sau cùng nên server không còn gắn máy vào u1.
    expect(t.unregisterDevice).not.toHaveBeenCalled();
    release();
    await Promise.all([pending, loggingOut]);
    expect(t.unregisterDevice).toHaveBeenCalledWith('dev-1');
    // Đăng nhập lại cùng tài khoản: gửi lại vì phiên trước đã hủy.
    t.uc.reopen();
    await t.uc.syncDevice('u1');
    expect(t.registerDevice).toHaveBeenCalledTimes(2);
  });

  it('từ lúc đăng xuất tới lần đăng nhập sau: không gửi thiết bị (về lại app, token đổi)', async () => {
    const t = setup();
    await t.uc.syncDevice('u1');
    let release!: () => void;
    t.unregisterDevice.mockImplementationOnce(() => new Promise<undefined>((r) => (release = () => r(undefined))));
    const loggingOut = t.uc.unregister();
    // Trong lúc chờ DELETE: app quay lại từ nền, FCM đổi token, hỏi quyền.
    await t.uc.syncDevice('u1');
    await t.uc.syncDevice('u1', 'tok-2');
    await t.uc.askPermissionOnce('u1');
    release();
    await loggingOut;
    await t.uc.syncDevice('u1');
    expect(t.registerDevice).toHaveBeenCalledTimes(1);
    t.uc.reopen();
    await t.uc.syncDevice('u2');
    expect(t.registerDevice).toHaveBeenCalledTimes(2);
  });

  it('mạng yếu: đăng xuất chỉ chờ tới hạn; DELETE chưa bắt đầu thì bỏ', async () => {
    const t = setup();
    let release!: () => void;
    t.registerDevice.mockImplementationOnce(() => new Promise<undefined>((r) => (release = () => r(undefined))));
    void t.uc.syncDevice('u1');
    await vi.waitFor(() => expect(t.registerDevice).toHaveBeenCalledTimes(1));
    const loggingOut = t.uc.unregister();
    t.expire();
    await expect(loggingOut).resolves.toBeUndefined();
    // PUT treo xong sau khi đã đăng xuất: DELETE không gửi nữa (token phiên đã bị xóa).
    release();
    await new Promise((r) => setTimeout(r, 0));
    expect(t.unregisterDevice).not.toHaveBeenCalled();
  });

  it('DELETE đang chạy khi hết hạn thì vẫn chạy tiếp; lần đăng nhập sau chờ nó xong mới PUT', async () => {
    const t = setup();
    let release!: () => void;
    t.unregisterDevice.mockImplementationOnce(() => new Promise<undefined>((r) => (release = () => r(undefined))));
    const loggingOut = t.uc.unregister();
    await vi.waitFor(() => expect(t.unregisterDevice).toHaveBeenCalledTimes(1));
    t.expire();
    await loggingOut;
    t.uc.reopen();
    const signingIn = t.uc.syncDevice('u2');
    await Promise.resolve();
    expect(t.registerDevice).not.toHaveBeenCalled();
    release();
    await signingIn;
    expect(t.registerDevice).toHaveBeenCalledTimes(1);
  });

  it('đăng xuất: DELETE xong mới xóa thông báo trên khay', async () => {
    const t = setup();
    let release!: () => void;
    t.unregisterDevice.mockImplementationOnce(() => new Promise<undefined>((r) => (release = () => r(undefined))));
    const loggingOut = t.uc.unregister();
    await vi.waitFor(() => expect(t.unregisterDevice).toHaveBeenCalledTimes(1));
    expect(t.dismissAll).not.toHaveBeenCalled();
    release();
    await loggingOut;
    expect(t.dismissAll).toHaveBeenCalledTimes(1);
  });

  it('DELETE lỗi hoặc quá hạn: vẫn xóa thông báo trên khay; xóa lỗi không chặn đăng xuất', async () => {
    const t = setup();
    t.unregisterDevice.mockRejectedValueOnce(new Error('offline'));
    t.dismissAll.mockRejectedValueOnce(new Error('denied'));
    await expect(t.uc.unregister()).resolves.toBeUndefined();
    expect(t.dismissAll).toHaveBeenCalledTimes(1);

    const slow = setup();
    slow.unregisterDevice.mockImplementationOnce(() => new Promise<undefined>(() => undefined));
    const loggingOut = slow.uc.unregister();
    await vi.waitFor(() => expect(slow.unregisterDevice).toHaveBeenCalledTimes(1));
    slow.expire();
    await loggingOut;
    expect(slow.dismissAll).toHaveBeenCalledTimes(1);
  });

  it('hủy đăng ký lỗi mạng không chặn đăng xuất', async () => {
    const t = setup();
    t.unregisterDevice.mockRejectedValueOnce(new Error('offline'));
    await expect(t.uc.unregister()).resolves.toBeUndefined();
  });

  it('nền tảng chưa hỗ trợ: không gọi gì', async () => {
    const t = setup({ platform: null });
    await t.uc.syncDevice('u1');
    await t.uc.unregister();
    expect(await t.uc.askPermissionOnce('u1')).toBe('undetermined');
    expect(t.registerDevice).not.toHaveBeenCalled();
    expect(t.unregisterDevice).not.toHaveBeenCalled();
  });
});

describe('hỏi quyền một lần', () => {
  it('chưa hỏi: hỏi, ghi đã hỏi, gửi token', async () => {
    const t = setup({ permission: 'undetermined', afterRequest: 'granted' });
    expect(await t.uc.askPermissionOnce('u1')).toBe('granted');
    expect(t.wasAsked()).toBe(true);
    expect(t.registerDevice).toHaveBeenCalledWith('dev-1', { platform: 'android', pushToken: 'tok-1' });
  });

  it('đã hỏi rồi: không hỏi lại dù vẫn chưa cấp quyền', async () => {
    const t = setup({ permission: 'undetermined', asked: true });
    expect(await t.uc.askPermissionOnce('u1')).toBe('undetermined');
    expect(t.requestPermission).not.toHaveBeenCalled();
  });

  it('từ chối: gửi pushToken null', async () => {
    const t = setup({ permission: 'undetermined', afterRequest: 'denied' });
    expect(await t.uc.askPermissionOnce('u1')).toBe('denied');
    expect(t.registerDevice).toHaveBeenCalledWith('dev-1', { platform: 'android', pushToken: null });
  });
});

describe('đích khi chạm', () => {
  const graded = (id: string, submissionId: string): AppNotification => ({
    notificationId: id,
    type: 'writing_graded',
    payload: { submissionId },
    actor: null,
    readAt: null,
    createdAt: '2026-12-26T00:00:00Z',
  });

  it('chấm xong bài viết: tìm trong hộp thư để mở thẳng kết quả', async () => {
    const t = setup();
    t.inbox.push(graded('n1', 's1'));
    const target = await t.uc.targetOf(describePush({ type: 'writing_graded', notificationId: 'n1' })!);
    expect(target).toEqual({ route: 'PracticeDetour', params: { screen: 'WritingResult', params: { submissionId: 's1' } } });
  });

  it('không thấy trong hộp thư: mở hộp thư', async () => {
    const t = setup();
    t.inbox.push(graded('n9', 's9'));
    expect(await t.uc.targetOf(describePush({ type: 'writing_graded', notificationId: 'n1' })!)).toEqual({ route: 'NotificationInbox', params: undefined });
  });

  it('loại khác dùng đích có sẵn, không tra hộp thư', async () => {
    const t = setup();
    expect(await t.uc.targetOf(describePush({ type: 'badge_earned', notificationId: 'n1' })!)).toEqual({ route: 'Badges', params: undefined });
  });
});

describe('chữ thông báo đẩy', () => {
  const t = (key: string, params?: Record<string, string>) => (params ? `${key}|${JSON.stringify(params)}` : key);

  it('nhắc học, sắp mất streak có tiêu đề và dòng phụ riêng', () => {
    expect(pushText(describePush({ type: 'streak_at_risk' })!, t)).toEqual({ title: 'push.streak_at_risk.title', body: 'push.streak_at_risk.body' });
  });

  it('loại xã hội dùng câu của hộp thư; thiếu tên thì dùng "một người bạn"', () => {
    expect(pushText(describePush({ type: 'friend_request', actorName: 'Hà' })!, t).title).toBe('settings.inbox.type.friend_request|{"name":"Hà"}');
    expect(pushText(describePush({ type: 'friend_request' })!, t).title).toBe('settings.inbox.type.friend_request|{"name":"settings.inbox.someone"}');
  });

  it('bài mới, xong cấp: bản không có cấp độ', () => {
    expect(pushText(describePush({ type: 'new_content' })!, t).title).toBe('settings.inbox.type.new_content_nolevel');
    expect(pushText(describePush({ type: 'level_completed' })!, t).title).toBe('settings.inbox.type.level_completed_nolevel');
  });
});

describe('chạm thông báo', () => {
  it('dựng lại thông báo từ dữ liệu đi kèm; dữ liệu không phải của PELA bỏ qua', () => {
    const t = setup();
    const opened: string[] = [];
    t.uc.onOpen((m) => opened.push(m.kind));
    t.tap({ type: 'badge_earned', notificationId: 'n1' });
    t.tap({ foo: 'bar' });
    expect(opened).toEqual(['badge_earned']);
  });
});

describe('thông báo đến khi app đang mở', () => {
  it('chỉ báo thông báo có trong hộp thư (có notificationId)', () => {
    const t = setup();
    const got: string[] = [];
    t.uc.onInboxPush((m) => got.push(m.kind));
    t.receive({ type: 'friend_request', notificationId: 'n1', actorName: 'Hà' });
    t.receive({ type: 'daily_reminder', localDate: '2026-12-26' });
    t.receive({ foo: 'bar' });
    expect(got).toEqual(['friend_request']);
  });

  it('nền tảng chưa hỗ trợ push: không nghe', () => {
    const t = setup({ platform: null });
    const got: string[] = [];
    t.uc.onInboxPush((m) => got.push(m.kind));
    t.receive({ type: 'friend_request', notificationId: 'n1' });
    expect(got).toEqual([]);
  });
});

describe('push làm đổi màn Bạn bè', () => {
  it('lời mời và chấp nhận kết bạn thì có; loại khác thì không', () => {
    const kinds = ['friend_request', 'friend_accepted', 'friend_overtake', 'badge_earned', 'daily_reminder'];
    expect(kinds.filter((type) => affectsFriends(describePush({ type, notificationId: 'n1' })!))).toEqual(['friend_request', 'friend_accepted']);
  });
});

describe('push vừa đến: có hiện không', () => {
  it('còn phiên: hiện thông báo của PELA, bỏ dữ liệu lạ', async () => {
    const t = setup();
    expect((await t.uc.messageToShow({ type: 'friend_request', notificationId: 'n1', actorName: 'Hà' }))?.kind).toBe('friend_request');
    expect(await t.uc.messageToShow({ foo: 'bar' })).toBeNull();
  });

  it('đã đăng xuất hoặc phiên hết hạn (không còn token): không hiện', async () => {
    const t = setup({ session: false });
    expect(await t.uc.messageToShow({ type: 'friend_request', notificationId: 'n1', actorName: 'Hà' })).toBeNull();
    t.setSession(true);
    expect(await t.uc.messageToShow({ type: 'daily_reminder', localDate: '2026-12-26' })).not.toBeNull();
  });
});

describe('chạm thông báo thì đánh dấu đã đọc', () => {
  it('thông báo có trong hộp thư: đánh dấu đúng id', async () => {
    const t = setup();
    await t.uc.markOpened(describePush({ type: 'friend_request', notificationId: 'n1' })!);
    expect(t.markRead).toHaveBeenCalledWith(['n1']);
  });

  it('nhắc học, sắp mất streak không có trong hộp thư: không gọi', async () => {
    const t = setup();
    await t.uc.markOpened(describePush({ type: 'daily_reminder', localDate: '2026-12-26' })!);
    await t.uc.markOpened(describePush({ type: 'streak_at_risk', localDate: '2026-12-26' })!);
    expect(t.markRead).not.toHaveBeenCalled();
  });

  it('lỗi mạng không ném lỗi', async () => {
    const t = setup();
    t.markRead.mockRejectedValueOnce(new Error('offline'));
    await expect(t.uc.markOpened(describePush({ type: 'badge_earned', notificationId: 'n1' })!)).resolves.toBeUndefined();
  });
});

describe('trạng thái quyền của hệ điều hành', () => {
  it('Android 13+ chưa hỏi lần nào (denied nhưng còn hỏi được) là undetermined', () => {
    expect(toPushPermission({ granted: false, canAskAgain: true })).toBe('undetermined');
  });

  it('không cho hỏi nữa là denied; đã cấp là granted', () => {
    expect(toPushPermission({ granted: false, canAskAgain: false })).toBe('denied');
    expect(toPushPermission({ granted: true, canAskAgain: false })).toBe('granted');
  });
});
