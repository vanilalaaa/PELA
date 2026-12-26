import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CommonActions, StackRouter, type CommonNavigationAction } from '@react-navigation/routers';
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

/** Gọi `openNotificationTarget` và ghi lại lệnh navigate nó phát ra. */
const opened = (n: (typeof NOTIFICATIONS)[number]): [string, unknown] => {
  const target = describeNotification(n).target;
  if (!target) throw new Error(`${n.type}: không có đích`);
  const calls: [string, unknown][] = [];
  openNotificationTarget({ navigate: ((route: string, params?: unknown) => calls.push([route, params])) as never }, target);
  expect(calls).toHaveLength(1);
  return calls[0]!;
};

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
    const router = StackRouter({});
    const options = { routeNames: ROOT, routeParamList: {}, routeGetIdList: {} };
    type State = ReturnType<typeof router.getRehydratedState>;
    const run = (state: State, action: CommonNavigationAction): State | null => {
      const next = router.getStateForAction(state, action, options);
      return next ? router.getRehydratedState(next, options) : null;
    };
    const inbox = router.getRehydratedState({ stale: true, index: 1, routes: [{ name: 'Main' }, { name: 'NotificationInbox' }] }, options);

    const [route, params] = opened(NOTIFICATIONS[3]!);
    const state = run(inbox, CommonActions.navigate(route, params as object));
    expect(state?.routes.map((r) => r.name)).toEqual(['Main', 'NotificationInbox', 'PracticeDetour']);
    expect(state?.routes[2]?.params).toEqual({ screen: 'WritingResult', params: { submissionId: 's1' } });
    expect(run(state!, CommonActions.goBack())?.routes.map((r) => r.name)).toEqual(['Main', 'NotificationInbox']);

    // Lỗi cũ: stack gốc không có WritingResult nên bỏ qua lệnh, chạm thông báo không mở gì
    expect(run(inbox, CommonActions.navigate('WritingResult', { submissionId: 's1' }))).toBeNull();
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
  const openTarget = (target: NotificationTarget): [string, unknown] => {
    const calls: [string, unknown][] = [];
    openNotificationTarget({ navigate: ((route: string, params?: unknown) => calls.push([route, params])) as never }, target);
    expect(calls).toHaveLength(1);
    return calls[0]!;
  };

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
