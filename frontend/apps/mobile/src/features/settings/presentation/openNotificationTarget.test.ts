import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CommonActions, StackActions, StackRouter, TabRouter, type CommonNavigationAction, type NavigationAction } from '@react-navigation/routers';
import { describe, expect, it } from 'vitest';
import { describeNotification, type NotificationTarget } from '../application/notificationContent';
import { describePush } from '../application/push';
import { openNotificationTarget } from './openNotificationTarget';

/** Tên màn khai báo trong một navigator, đọc từ mã nguồn (`<Stack.Screen name="…"`), để đối chiếu với màn thật sự có. */
const screensOf = (rel: string): string[] =>
  [...readFileSync(join(__dirname, '../../..', rel), 'utf8').matchAll(/<Stack\.Screen\s+name="(\w+)"/g)].map((m) => m[1]!);
const ROOT = screensOf('app/navigation/RootNavigator.tsx');
const PRACTICE = screensOf('app/navigation/PracticeNavigator.tsx');

const actor = { userId: 'u1', fullName: 'Thu Hà', username: 'thuha', avatarUrl: null };
/** Mọi loại thông báo có đích, payload đủ trường như backend gửi (openapi `Notification.payload`). */
const NOTIFICATIONS = [
  { type: 'friend_request', payload: {}, actor },
  { type: 'friend_accepted', payload: {}, actor },
  { type: 'friend_overtake', payload: { periodStart: '2026-12-21' }, actor },
  { type: 'writing_graded', payload: { submissionId: 's1' }, actor: null },
  { type: 'badge_earned', payload: { badgeId: 'b1' }, actor: null },
  { type: 'new_content', payload: { topicId: 't1', cefrLevel: 'A2' }, actor: null },
  { type: 'new_content', payload: {}, actor: null },
  { type: 'level_completed', payload: { level: 'A1', nextLevel: 'A2' }, actor: null },
];

/** Lệnh `openNotificationTarget` phát ra: `navigate(route, params)` hoặc `popTo` về tab (ghi thành action để chạy trên router). */
type Call = { via: 'navigate'; route: string; params: unknown } | { via: 'dispatch'; action: NavigationAction };

const record = (target: NotificationTarget): Call => {
  const calls: Call[] = [];
  openNotificationTarget(
    {
      navigate: ((route: string, params?: unknown) => calls.push({ via: 'navigate', route, params })) as never,
      popTo: ((name: string, params?: object) => calls.push({ via: 'dispatch', action: StackActions.popTo(name, params) })) as never,
    },
    target,
  );
  expect(calls).toHaveLength(1);
  return calls[0]!;
};

/** Route và tham số của lệnh, dù là `navigate` hay `popTo`. */
const routeOf = (c: Call): [string, unknown] => {
  if (c.via === 'navigate') return [c.route, c.params];
  const payload = c.action.payload as { name: string; params?: unknown };
  return [payload.name, payload.params];
};

const targetOf = (n: (typeof NOTIFICATIONS)[number]): NotificationTarget => {
  const target = describeNotification(n).target;
  if (!target) throw new Error(`${n.type}: không có đích`);
  return target;
};

/** Gọi `openNotificationTarget` và trả route, tham số của lệnh nó phát ra. */
const opened = (n: (typeof NOTIFICATIONS)[number]): [string, unknown] => routeOf(record(targetOf(n)));

/** Stack gốc thật (tên màn đọc từ RootNavigator) để chạy lệnh điều hướng và xem stack sau đó. */
const rootRouter = StackRouter({});
const rootOptions = { routeNames: ROOT, routeParamList: {}, routeGetIdList: {} };
type RootState = ReturnType<typeof rootRouter.getRehydratedState>;
const rootState = (...names: string[]): RootState =>
  rootRouter.getRehydratedState({ stale: true, index: names.length - 1, routes: names.map((name) => ({ name })) }, rootOptions);
const runRoot = (state: RootState, action: NavigationAction): RootState | null => {
  const next = rootRouter.getStateForAction(state, action as CommonNavigationAction, rootOptions);
  return next ? rootRouter.getRehydratedState(next, rootOptions) : null;
};
/** Chạy lệnh mà `openNotificationTarget` phát ra trên một stack gốc. */
const openOn = (state: RootState, target: NotificationTarget): RootState | null => {
  const c = record(target);
  return runRoot(state, c.via === 'dispatch' ? c.action : CommonActions.navigate(c.route, c.params as object));
};
const names = (s: RootState | null) => s?.routes.map((r) => r.name);

describe('mở đích thông báo từ hộp thư', () => {
  it('đọc được danh sách màn của stack gốc và stack Luyện tập', () => {
    expect(ROOT).toEqual(expect.arrayContaining(['Main', 'NotificationInbox', 'PracticeDetour', 'Friends', 'Badges']));
    expect(PRACTICE).toContain('WritingResult');
    expect(ROOT).not.toContain('WritingResult');
  });

  it.each(NOTIFICATIONS.map((n) => [n.type, n] as const))('%s: đích là route có thật trong stack gốc', (_, n) => {
    const [route, params] = opened(n);
    expect(ROOT).toContain(route);
    if (route === 'PracticeDetour') expect(PRACTICE).toContain((params as { screen: string }).screen);
  });

  it('bài viết đã chấm mở PracticeDetour → Kết quả chấm với submissionId', () => {
    expect(opened(NOTIFICATIONS[3]!)).toEqual(['PracticeDetour', { screen: 'WritingResult', params: { submissionId: 's1' } }]);
  });

  it('bài viết đã chấm: stack gốc nhận lệnh, mở Kết quả chấm trên hộp thư, Back về lại hộp thư', () => {
    const inbox = rootState('Main', 'NotificationInbox');
    const state = openOn(inbox, targetOf(NOTIFICATIONS[3]!));
    expect(names(state)).toEqual(['Main', 'NotificationInbox', 'PracticeDetour']);
    expect(state?.routes[2]?.params).toEqual({ screen: 'WritingResult', params: { submissionId: 's1' } });
    expect(names(runRoot(state!, CommonActions.goBack()))).toEqual(['Main', 'NotificationInbox']);

    // Lỗi cũ: stack gốc không có WritingResult nên bỏ qua lệnh, chạm thông báo không mở gì
    expect(runRoot(inbox, CommonActions.navigate('WritingResult', { submissionId: 's1' }))).toBeNull();
  });
});

describe('đích là một tab: về bộ tab đang có (GAP-143)', () => {
  const overtake = targetOf(NOTIFICATIONS[2]!);
  const newContent = targetOf(NOTIFICATIONS[5]!);

  it('dùng popTo, không navigate', () => {
    expect(record(overtake)).toMatchObject({ via: 'dispatch', action: { type: 'POP_TO', payload: { name: 'Main' } } });
    expect(record(newContent)).toMatchObject({ via: 'dispatch', action: { type: 'POP_TO' } });
  });

  it.each([
    ['hộp thư mở từ Trang chủ', ['Main', 'NotificationInbox']],
    ['hộp thư mở từ Cài đặt', ['Main', 'Settings', 'NotificationInbox']],
    ['push chạm lúc đang làm Daily', ['Main', 'ChallengeSession']],
    ['push chạm lúc đang sửa hồ sơ', ['Main', 'EditProfile']],
    ['push chạm lúc đang soạn bài qua PracticeDetour', ['Main', 'PracticeDetour']],
  ])('%s: chỉ còn một bộ tab, mở đúng tab', (_, stack) => {
    const state = openOn(rootState(...stack), overtake);
    expect(names(state)).toEqual(['Main']);
    expect(state?.routes[0]?.params).toEqual({ screen: 'Leaderboard' });

    const roadmap = openOn(rootState(...stack), newContent);
    expect(names(roadmap)).toEqual(['Main']);
    expect(roadmap?.routes[0]?.params).toEqual({ screen: 'Roadmap', params: { topicId: 't1' } });
  });

  it('lỗi cũ: navigate chồng thêm bộ tab trên hộp thư', () => {
    expect(names(runRoot(rootState('Main', 'NotificationInbox'), CommonActions.navigate('Main', { screen: 'Leaderboard' })))).toEqual([
      'Main',
      'NotificationInbox',
      'Main',
    ]);
  });

  it('Back ở tab đích về Trang chủ, Back ở Trang chủ thì rời bộ tab (thoát app)', () => {
    const tabs = TabRouter({});
    const tabOptions = { routeNames: ['Home', 'Roadmap', 'Practice', 'Leaderboard', 'Profile'], routeParamList: {}, routeGetIdList: {} };
    const home = tabs.getInitialState(tabOptions);
    const onLeaderboard = tabs.getStateForAction(home, CommonActions.navigate('Leaderboard'), tabOptions)!;
    const back = tabs.getRehydratedState(tabs.getStateForAction(tabs.getRehydratedState(onLeaderboard, tabOptions), CommonActions.goBack(), tabOptions)!, tabOptions);
    expect(back.routes[back.index]?.name).toBe('Home');
    expect(tabs.getStateForAction(back, CommonActions.goBack(), tabOptions)).toBeNull();
  });

  it('đích không phải tab vẫn mở trên hộp thư, Back về hộp thư', () => {
    for (const n of [NOTIFICATIONS[0]!, NOTIFICATIONS[1]!, NOTIFICATIONS[4]!]) {
      expect(record(targetOf(n)).via).toBe('navigate');
      const state = openOn(rootState('Main', 'NotificationInbox'), targetOf(n));
      expect(names(state)?.slice(0, 2)).toEqual(['Main', 'NotificationInbox']);
      expect(names(state)).toHaveLength(3);
      expect(names(runRoot(state!, CommonActions.goBack()))).toEqual(['Main', 'NotificationInbox']);
    }
  });
});

/** Mọi loại thông báo đẩy backend gửi (NotificationType), dữ liệu như FCM data-only (ADR 0009 §7). */
const PUSH_TYPES = [
  'daily_reminder',
  'streak_at_risk',
  'friend_request',
  'friend_accepted',
  'writing_graded',
  'new_content',
  'friend_overtake',
  'badge_earned',
  'level_completed',
  'something_new',
];

describe('mở đích thông báo đẩy', () => {
  const openTarget = (target: NotificationTarget): [string, unknown] => routeOf(record(target));

  it.each(PUSH_TYPES)('%s: đích là route có thật trong stack gốc', (type) => {
    const message = describePush({ type, notificationId: 'n1' });
    expect(ROOT).toContain(openTarget(message!.target)[0]);
  });

  it('theo bảng FLOW-12', () => {
    const route = (type: string) => openTarget(describePush({ type })!.target);
    expect(route('daily_reminder')).toEqual(['ChallengeSession', { type: 'daily' }]);
    expect(route('streak_at_risk')).toEqual(['Streak', undefined]);
    expect(route('friend_request')).toEqual(['Friends', { tab: 'requests' }]);
    expect(route('friend_overtake')).toEqual(['Main', { screen: 'Leaderboard' }]);
    expect(route('new_content')).toEqual(['Main', { screen: 'Roadmap', params: undefined }]);
    expect(route('writing_graded')).toEqual(['NotificationInbox', undefined]);
  });
});
