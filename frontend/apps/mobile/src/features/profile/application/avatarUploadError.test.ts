import { describe, expect, it } from 'vitest';
import { avatarUploadError, canRetryAvatar } from './profileUseCases';

describe('avatarUploadError (POST /account/avatar)', () => {
  it('server từ chối ảnh dù đã kiểm ở máy: dùng đúng câu theo mã', () => {
    expect(avatarUploadError({ status: 413, code: 'AVATAR_TOO_LARGE' })).toBe('tooLarge');
    expect(avatarUploadError({ status: 415, code: 'AVATAR_UNSUPPORTED_TYPE' })).toBe('format');
    expect(avatarUploadError({ status: 503, code: 'STORAGE_UNAVAILABLE' })).toBe('storage');
    expect(avatarUploadError({ status: 0 })).toBe('upload');
    expect(avatarUploadError(new Error('x'))).toBe('upload');
  });
});

describe('canRetryAvatar', () => {
  it('500 khi tải ảnh lần đầu (API-84), mất mạng, lưu trữ bận thì cho thử lại; ảnh sai thì không', () => {
    expect(canRetryAvatar(avatarUploadError({ status: 500, code: 'INTERNAL_ERROR' }))).toBe(true);
    expect(canRetryAvatar(avatarUploadError({ status: 0 }))).toBe(true);
    expect(canRetryAvatar(avatarUploadError({ status: 503, code: 'STORAGE_UNAVAILABLE' }))).toBe(true);
    expect(canRetryAvatar(avatarUploadError({ status: 413, code: 'AVATAR_TOO_LARGE' }))).toBe(false);
    expect(canRetryAvatar(avatarUploadError({ status: 415, code: 'AVATAR_UNSUPPORTED_TYPE' }))).toBe(false);
  });
});
