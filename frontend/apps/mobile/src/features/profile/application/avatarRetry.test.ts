import { describe, expect, it } from 'vitest';
import { AVATAR_RETRY_IDLE, avatarShownUri, nextAvatarRetry, type AvatarRetryEvent, type AvatarRetryState } from './avatarRetry';
import { avatarUploadError, canRetryAvatar } from './profileUseCases';

type F = string;
/** Sự kiện gửi lỗi dựng từ lỗi thô, đúng như ViewModel làm với kết quả `saveEdits`. */
const sendFailed = (e: unknown): AvatarRetryEvent<F> => ({ type: 'sendFailed', error: avatarUploadError(e), retryable: canRetryAvatar(e) });
const run = (events: AvatarRetryEvent<F>[], start: AvatarRetryState<F> = AVATAR_RETRY_IDLE) => events.reduce(nextAvatarRetry, start);

/** Đã chọn ảnh A (qua kiểm ở máy), chưa bấm Lưu. */
const pendingA = run([{ type: 'picked', file: 'A' }]);
/** Bấm Lưu, A bị 500: còn câu lỗi và A vẫn chờ lưu để bấm Lưu lại. */
const failedA = run([sendFailed({ status: 500, code: 'INTERNAL_ERROR' })], pendingA);

describe('nextAvatarRetry (ảnh chờ lưu ở Sửa hồ sơ, GAP-144)', () => {
  it('chọn ảnh chỉ giữ làm ảnh chờ lưu, chưa có lỗi; bấm Lưu thành công thì hết ảnh chờ lưu', () => {
    expect(pendingA).toEqual({ error: null, file: 'A' });
    expect(nextAvatarRetry(pendingA, { type: 'sent' })).toEqual({ error: null, file: null });
  });

  it('chọn ảnh B thay A: B thành ảnh chờ lưu, câu lỗi của A ẩn đi', () => {
    expect(nextAvatarRetry(failedA, { type: 'picked', file: 'B' })).toEqual({ error: null, file: 'B' });
  });

  it('lỗi server tạm thời (500, mất mạng, lưu trữ bận, lỗi không rõ) giữ A để bấm Lưu lại', () => {
    expect(failedA).toEqual({ error: 'upload', file: 'A' });
    expect(nextAvatarRetry(pendingA, sendFailed({ status: 0 }))).toEqual({ error: 'upload', file: 'A' });
    expect(nextAvatarRetry(pendingA, sendFailed({ status: 503, code: 'STORAGE_UNAVAILABLE' }))).toEqual({ error: 'storage', file: 'A' });
    expect(nextAvatarRetry(pendingA, sendFailed(new Error('x')))).toEqual({ error: 'upload', file: 'A' });
  });

  it('server từ chối chính ảnh (sai định dạng, quá lớn, 403, 422) thì bỏ A, phải chọn ảnh khác', () => {
    expect(nextAvatarRetry(pendingA, sendFailed({ status: 415, code: 'AVATAR_UNSUPPORTED_TYPE' }))).toEqual({ error: 'format', file: null });
    expect(nextAvatarRetry(pendingA, sendFailed({ status: 413, code: 'AVATAR_TOO_LARGE' }))).toEqual({ error: 'tooLarge', file: null });
    expect(nextAvatarRetry(pendingA, sendFailed({ status: 403, code: 'FORBIDDEN' }))).toEqual({ error: 'upload', file: null });
    expect(nextAvatarRetry(pendingA, sendFailed({ status: 422, code: 'VALIDATION_FAILED' }))).toEqual({ error: 'upload', file: null });
  });

  it('ảnh mới hỏng ở máy (sai định dạng, quá lớn, nén lỗi): báo lỗi của ảnh mới, A đang hiện vẫn chờ lưu', () => {
    expect(nextAvatarRetry(pendingA, { type: 'localFailed', reason: 'format' })).toEqual({ error: 'format', file: 'A' });
    expect(nextAvatarRetry(pendingA, { type: 'localFailed', reason: 'tooLarge' })).toEqual({ error: 'tooLarge', file: 'A' });
    expect(run([{ type: 'localFailed', reason: avatarUploadError(new Error('nén lỗi')) }])).toEqual({ error: 'upload', file: null });
  });

  it('hủy bộ chọn giữ nguyên; chưa có quyền thì báo lỗi quyền, giữ A', () => {
    expect(nextAvatarRetry(failedA, { type: 'cancelled' })).toBe(failedA);
    expect(nextAvatarRetry(pendingA, { type: 'denied' })).toEqual({ error: 'denied', file: 'A' });
  });

  it('đóng câu lỗi thì A vẫn chờ lưu', () => {
    expect(nextAvatarRetry(failedA, { type: 'dismissed' })).toEqual({ error: null, file: 'A' });
  });
});

describe('avatarShownUri: ảnh ở khung ảnh 43 sau khi lưu', () => {
  const before = { avatarUrl: 'https://signed/old.jpg' };
  const saved = { uri: 'file:///new.jpg', profile: before };

  it('ảnh chờ lưu luôn hiện trước', () => {
    expect(avatarShownUri({ pendingUri: 'file:///pending.jpg', saved, profile: before, serverUrl: before.avatarUrl })).toBe('file:///pending.jpg');
  });

  it('đã lưu ảnh mà đọc lại và tải lại hồ sơ đều lỗi (vẫn là hồ sơ cũ): hiện ảnh vừa lưu, không hiện ảnh cũ', () => {
    expect(avatarShownUri({ pendingUri: null, saved, profile: before, serverUrl: before.avatarUrl })).toBe('file:///new.jpg');
  });

  it('hồ sơ mới đã về: hiện ảnh trên server', () => {
    const fresh = { avatarUrl: 'https://signed/new.jpg' };
    expect(avatarShownUri({ pendingUri: null, saved, profile: fresh, serverUrl: fresh.avatarUrl })).toBe('https://signed/new.jpg');
  });

  it('chưa lưu ảnh nào: ảnh trên server, không có thì null', () => {
    expect(avatarShownUri({ pendingUri: null, saved: null, profile: before, serverUrl: before.avatarUrl })).toBe('https://signed/old.jpg');
    expect(avatarShownUri({ pendingUri: null, saved: null, profile: before, serverUrl: null })).toBeNull();
  });
});
