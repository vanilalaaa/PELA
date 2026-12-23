import { describe, expect, it } from 'vitest';
import {
  REPORT_NOTE_MAX,
  mapSocialError,
  needsRefresh,
  matchesQuery,
  normalizeSearch,
  relationAction,
  searchQueryValid,
  validateReport,
  withAccepted,
  withoutFriend,
  withoutRequest,
} from './socialRules';
import type { FriendRequests, UserCard } from './types';

const card = (userId: string, fullName: string, username: string | null = null): UserCard => ({
  userId,
  fullName,
  username,
  avatarUrl: null,
  cefrLevel: 'A1',
  relation: 'none',
  requestId: null,
});

describe('tìm kiếm không phân biệt dấu (Friend.Search.Query)', () => {
  it('bỏ dấu, đ → d, chữ thường', () => {
    expect(normalizeSearch('  Đặng  Thị  ĐÀO ')).toBe('dang thi dao');
    expect(normalizeSearch('Nguyễn Thuỳ')).toBe('nguyen thuy');
  });
  it('khớp tên hoặc @id, gõ không dấu vẫn thấy có dấu', () => {
    const u = card('1', 'Đặng Thị Đào', 'daodang');
    expect(matchesQuery(u, 'dao')).toBe(true);
    expect(matchesQuery(u, 'ĐẶNG')).toBe(true);
    expect(matchesQuery(u, '@daod')).toBe(true);
    expect(matchesQuery(u, 'xyz')).toBe(false);
    expect(matchesQuery(u, '   ')).toBe(false);
  });
  it('từ 2 ký tự mới tìm', () => {
    expect(searchQueryValid('a')).toBe(false);
    expect(searchQueryValid(' đ ')).toBe(false);
    expect(searchQueryValid('ha')).toBe(true);
  });
});

describe('nút chính theo quan hệ', () => {
  it('map đủ 4 quan hệ', () => {
    expect(['none', 'outgoing', 'incoming', 'friend'].map((r) => relationAction(r as never))).toEqual(['add', 'cancel', 'accept', 'friends']);
  });
});

describe('báo cáo (UC-26)', () => {
  it('"Khác" bắt buộc ghi chú, ≤ 200 ký tự', () => {
    expect(validateReport('other', '   ')).toEqual({ ok: false, error: 'noteRequired' });
    expect(validateReport('other', 'a'.repeat(REPORT_NOTE_MAX + 1))).toEqual({ ok: false, error: 'noteTooLong' });
    expect(validateReport('other', ` ${'a'.repeat(REPORT_NOTE_MAX)} `)).toEqual({ ok: true, note: 'a'.repeat(REPORT_NOTE_MAX) });
  });
  it('lý do khác không gửi ghi chú', () => {
    expect(validateReport('spam', 'bỏ qua')).toEqual({ ok: true, note: null });
  });
});

describe('cập nhật lạc quan', () => {
  const u1 = card('1', 'Bảo');
  const u2 = card('2', 'An');
  const reqs: FriendRequests = {
    incoming: [{ requestId: 'r1', user: { ...u1, relation: 'incoming', requestId: 'r1' }, createdAt: 'x' }],
    outgoing: [{ requestId: 'r2', user: { ...u2, relation: 'outgoing', requestId: 'r2' }, createdAt: 'x' }],
  };
  it('bỏ lời mời nhận / gửi', () => {
    expect(withoutRequest(reqs, 'r1').incoming).toEqual([]);
    expect(withoutRequest(reqs, 'r2').outgoing).toEqual([]);
    expect(withoutRequest(reqs, 'r1').outgoing).toHaveLength(1);
  });
  it('chấp nhận → thành bạn bè, xếp theo tên', () => {
    const friends = withAccepted([card('9', 'Cúc')], reqs, 'r1');
    expect(friends.map((f) => f.fullName)).toEqual(['Bảo', 'Cúc']);
    expect(friends[0]?.relation).toBe('friend');
    expect(withAccepted([], reqs, 'nope')).toEqual([]);
  });
  it('hủy kết bạn', () => {
    expect(withoutFriend([u1, u2], '1').map((f) => f.userId)).toEqual(['2']);
  });
});

describe('mapSocialError', () => {
  it('ánh xạ theo mã', () => {
    const e = (status: number, code = '') => ({ status, code });
    expect(mapSocialError(e(0))).toBe('offline');
    expect(mapSocialError(e(409, 'REQUEST_PENDING'))).toBe('duplicate');
    expect(mapSocialError(e(409, 'REPORT_ALREADY_OPEN'))).toBe('reportPending');
    expect(mapSocialError(e(409, 'ALREADY_FRIENDS'))).toBe('alreadyFriends');
    expect(mapSocialError(e(409, 'REQUEST_NOT_PENDING'))).toBe('requestHandled');
    expect(mapSocialError(e(403, 'REQUEST_ACTION_NOT_ALLOWED'))).toBe('notAllowed');
    expect(mapSocialError(e(404, 'REQUEST_NOT_FOUND'))).toBe('notFound');
    expect(mapSocialError(e(422, 'CANNOT_FRIEND_SELF'))).toBe('invalid');
    expect(mapSocialError(e(404))).toBe('notFound');
    expect(mapSocialError(e(422))).toBe('invalid');
    expect(mapSocialError(e(500))).toBe('unknown');
  });
  it('needsRefresh: chỉ khi quan hệ đã đổi ở nơi khác', () => {
    expect(needsRefresh('requestHandled')).toBe(true);
    expect(needsRefresh('alreadyFriends')).toBe(true);
    expect(needsRefresh('duplicate')).toBe(false);
    expect(needsRefresh('offline')).toBe(false);
  });
});
