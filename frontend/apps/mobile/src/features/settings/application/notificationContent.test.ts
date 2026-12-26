import { describe, expect, it } from 'vitest';
import { applyInboxRefresh, describeNotification, mergeNotificationPages } from './notificationContent';
import type { AppNotification } from './types';

const actor = { userId: 'u1', fullName: 'Thu Hà', username: 'thuha', avatarUrl: null };

describe('describeNotification', () => {
  it('lời mời kết bạn: có tên người gửi, mở tab Lời mời', () => {
    const c = describeNotification({ type: 'friend_request', payload: {}, actor });
    expect(c.kind).toBe('friend_request');
    expect(c.params.name).toBe('Thu Hà');
    expect(c.target).toEqual({ route: 'Friends', params: { tab: 'requests' } });
  });
  it('lời mời được chấp nhận: có tên người chấp nhận, mở danh sách bạn', () => {
    const c = describeNotification({ type: 'friend_accepted', payload: {}, actor });
    expect([c.kind, c.params.name, c.hasActor]).toEqual(['friend_accepted', 'Thu Hà', true]);
    expect(c.target).toEqual({ route: 'Friends', params: undefined });
  });
  it('tên rơi về username rồi null', () => {
    expect(describeNotification({ type: 'friend_overtake', payload: {}, actor: { ...actor, fullName: null } }).params.name).toBe('thuha');
    expect(describeNotification({ type: 'friend_overtake', payload: {}, actor: null }).params.name).toBeNull();
  });
  it('bài viết chấm xong mở kết quả; thiếu submissionId thì không có đích', () => {
    expect(describeNotification({ type: 'writing_graded', payload: { submissionId: 's1' }, actor: null }).target).toEqual({ route: 'PracticeDetour', params: { screen: 'WritingResult', params: { submissionId: 's1' } } });
    expect(describeNotification({ type: 'writing_graded', payload: {}, actor: null }).target).toBeNull();
  });
  it('chủ đề mới mang cấp độ và mở đúng chủ đề', () => {
    const c = describeNotification({ type: 'new_content', payload: { topicId: 't1', cefrLevel: 'A2' }, actor: null });
    expect(c.params.level).toBe('A2');
    expect(c.target).toEqual({ route: 'Main', params: { screen: 'Roadmap', params: { topicId: 't1' } } });
  });
  it('hoàn thành cấp độ mang cấp hiện tại và kế tiếp', () => {
    const c = describeNotification({ type: 'level_completed', payload: { level: 'A1', nextLevel: 'A2' }, actor: null });
    expect([c.params.level, c.params.nextLevel]).toEqual(['A1', 'A2']);
  });
  it('huy hiệu mở màn Huy hiệu', () => {
    expect(describeNotification({ type: 'badge_earned', payload: { badgeId: 'b' }, actor: null }).target).toEqual({ route: 'Badges', params: undefined });
  });
  it('loại lạ dùng nội dung chung, không đích', () => {
    const c = describeNotification({ type: 'future_type', payload: {}, actor: null });
    expect(c.kind).toBe('generic');
    expect(c.target).toBeNull();
  });
});

describe('mergeNotificationPages', () => {
  const n = (id: string): AppNotification => ({ notificationId: id, type: 'new_content', payload: {}, actor: null, readAt: null, createdAt: '2026-12-01T00:00:00Z' });
  it('nối trang mới và bỏ id trùng', () => {
    expect(mergeNotificationPages([n('a'), n('b')], [n('b'), n('c')]).map((x) => x.notificationId)).toEqual(['a', 'b', 'c']);
  });
});

describe('applyInboxRefresh (vào lại hộp thư, app về từ nền)', () => {
  const n = (id: string): AppNotification => ({ notificationId: id, type: 'new_content', payload: {}, actor: null, readAt: null, createdAt: '2026-12-01T00:00:00Z' });
  const ids = (xs: AppNotification[]) => xs.map((x) => x.notificationId);

  it('mới có trang đầu: thay hẳn để thông báo mới hiện lên đầu', () => {
    const next = applyInboxRefresh({ items: [n('a'), n('b')], total: 2, unread: 1, pages: 1, hasNewer: false }, { items: [n('new'), n('a'), n('b')], total: 3, unreadCount: 2 });
    expect(ids(next.items)).toEqual(['new', 'a', 'b']);
    expect([next.total, next.unread, next.pages, next.hasNewer]).toEqual([3, 2, 1, false]);
  });

  it('đã tải thêm trang: giữ danh sách và vị trí cuộn, cập nhật số chưa đọc, hiện nút có thông báo mới', () => {
    const current = { items: [n('a'), n('b'), n('c')], total: 30, unread: 1, pages: 2, hasNewer: false };
    const next = applyInboxRefresh(current, { items: [n('new'), n('a')], total: 31, unreadCount: 2 });
    expect(ids(next.items)).toEqual(['a', 'b', 'c']);
    expect([next.total, next.unread, next.pages, next.hasNewer]).toEqual([30, 2, 2, true]);
  });

  it('đã tải thêm trang mà trang đầu không có gì mới (chỉ đổi đã đọc): không hiện nút', () => {
    const current = { items: [n('a'), n('b'), n('c')], total: 30, unread: 2, pages: 2, hasNewer: false };
    const next = applyInboxRefresh(current, { items: [n('a'), n('b')], total: 30, unreadCount: 1 });
    expect([next.unread, next.hasNewer]).toEqual([1, false]);
  });

  it('nút đã hiện thì giữ tới khi người dùng bấm, kể cả lần tải sau không thấy gì mới', () => {
    const current = { items: [n('a'), n('b'), n('c')], total: 30, unread: 2, pages: 2, hasNewer: true };
    expect(applyInboxRefresh(current, { items: [n('a'), n('b')], total: 30, unreadCount: 2 }).hasNewer).toBe(true);
  });
});
