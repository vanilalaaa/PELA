import { describe, expect, it } from 'vitest';
import { AVATAR_RETRY_IDLE, nextAvatarRetry, type AvatarRetryEvent, type AvatarRetryState } from './avatarRetry';
import { avatarUploadError, canRetryAvatar } from './profileUseCases';

type F = string;
/** Sự kiện gửi lỗi dựng từ lỗi thô, đúng như ViewModel làm. */
const sendFailed = (file: F, e: unknown): AvatarRetryEvent<F> => ({ type: 'sendFailed', file, error: avatarUploadError(e), retryable: canRetryAvatar(e) });
const run = (events: AvatarRetryEvent<F>[], start: AvatarRetryState<F> = AVATAR_RETRY_IDLE) => events.reduce(nextAvatarRetry, start);

/** Ảnh A gửi lên bị 500: đang có câu lỗi và nút Thử lại gửi A. */
const failedA = run([{ type: 'picked' }, sendFailed('A', { status: 500, code: 'INTERNAL_ERROR' })]);

describe('nextAvatarRetry (ảnh chờ "Thử lại" ở Sửa hồ sơ)', () => {
  it('lỗi server tạm thời giữ đúng ảnh vừa gửi; lưu trữ bận cũng vậy', () => {
    expect(failedA).toEqual({ error: 'upload', file: 'A' });
    expect(run([sendFailed('A', { status: 503, code: 'STORAGE_UNAVAILABLE' })])).toEqual({ error: 'storage', file: 'A' });
  });

  it('review #55: sau khi A lỗi 500, chọn B sai định dạng → lỗi của B, không còn Thử lại (không gửi A)', () => {
    expect(run([{ type: 'picked' }, { type: 'localFailed', reason: 'format' }], failedA)).toEqual({ error: 'format', file: null });
  });

  it('review #55: sau khi A lỗi 500, ảnh B lỗi khi xử lý ở máy (nén) → lỗi của B, không còn Thử lại (không gửi A)', () => {
    expect(run([{ type: 'picked' }, { type: 'localFailed', reason: avatarUploadError(new Error('nén lỗi')) }], failedA)).toEqual({ error: 'upload', file: null });
  });

  it('B quá lớn cũng không có Thử lại', () => {
    expect(run([{ type: 'picked' }, { type: 'localFailed', reason: 'tooLarge' }], failedA)).toEqual({ error: 'tooLarge', file: null });
  });

  it('chọn được ảnh mới thì bỏ ảnh cũ ngay, trước khi kiểm định dạng/nén', () => {
    expect(nextAvatarRetry(failedA, { type: 'picked' })).toEqual({ error: null, file: null });
  });

  it('hủy bộ chọn giữ nguyên câu lỗi và nút Thử lại của ảnh cũ', () => {
    expect(nextAvatarRetry(failedA, { type: 'cancelled' })).toBe(failedA);
  });

  it('chưa có quyền ảnh: báo lỗi quyền, không bỏ ảnh đang giữ', () => {
    expect(nextAvatarRetry(failedA, { type: 'denied' })).toEqual({ error: 'denied', file: 'A' });
  });

  it('gửi lại: ẩn câu lỗi trong lúc gửi; thành công thì bỏ ảnh; lỗi tạm thời lần nữa thì vẫn giữ A', () => {
    const retrying = nextAvatarRetry(failedA, { type: 'retrying' });
    expect(retrying).toEqual({ error: null, file: 'A' });
    expect(nextAvatarRetry(retrying, { type: 'sent' })).toEqual({ error: null, file: null });
    expect(nextAvatarRetry(retrying, sendFailed('A', { status: 0 }))).toEqual({ error: 'upload', file: 'A' });
  });

  it('server từ chối ảnh (sai định dạng, quá lớn) thì không có Thử lại', () => {
    expect(nextAvatarRetry(failedA, sendFailed('A', { status: 415, code: 'AVATAR_UNSUPPORTED_TYPE' }))).toEqual({ error: 'format', file: null });
    expect(nextAvatarRetry(failedA, sendFailed('A', { status: 413, code: 'AVATAR_TOO_LARGE' }))).toEqual({ error: 'tooLarge', file: null });
  });

  it('lỗi 403, 422 (không phải lỗi tạm thời) thì không có Thử lại; lỗi không rõ (không có mã) thì có', () => {
    expect(nextAvatarRetry(failedA, sendFailed('A', { status: 403, code: 'FORBIDDEN' }))).toEqual({ error: 'upload', file: null });
    expect(nextAvatarRetry(failedA, sendFailed('A', { status: 422, code: 'VALIDATION_FAILED' }))).toEqual({ error: 'upload', file: null });
    expect(nextAvatarRetry(failedA, sendFailed('A', new Error('x')))).toEqual({ error: 'upload', file: 'A' });
  });

  it('đóng câu lỗi thì bỏ luôn ảnh đang giữ', () => {
    expect(nextAvatarRetry(failedA, { type: 'dismissed' })).toEqual({ error: null, file: null });
  });
});
