import { describe, expect, it } from 'vitest';
import { withProfileIdentity } from './sessionIdentity';

const me = { userId: 'u1', fullName: 'Uyen', username: 'uyen', avatarUrl: null as string | null, role: 'learner' };
const profile = { userId: 'u1', fullName: 'Uyen', username: 'uyen', avatarUrl: 'https://x/avatar.jpg?token=1' };

describe('cập nhật tài khoản trong phiên từ hồ sơ vừa tải', () => {
  it('ảnh đại diện mới: chép vào phiên, giữ các trường khác', () => {
    expect(withProfileIdentity(me, profile)).toEqual({ ...me, avatarUrl: 'https://x/avatar.jpg?token=1' });
  });

  it('đổi tên hoặc username: chép vào phiên', () => {
    expect(withProfileIdentity(me, { ...profile, avatarUrl: null, fullName: 'Thảo Uyên', username: 'thaouyen' })).toMatchObject({
      fullName: 'Thảo Uyên',
      username: 'thaouyen',
    });
  });

  it('bỏ ảnh đại diện: phiên cũng bỏ', () => {
    expect(withProfileIdentity({ ...me, avatarUrl: 'https://x/old.jpg' }, { ...profile, avatarUrl: null }).avatarUrl).toBeNull();
  });

  it('không có gì đổi: trả đúng đối tượng cũ', () => {
    const same = { ...me, avatarUrl: profile.avatarUrl };
    expect(withProfileIdentity(same, profile)).toBe(same);
    const noUsername = { userId: 'u1', fullName: 'Uyen' };
    expect(withProfileIdentity(noUsername, { ...profile, username: null, avatarUrl: null })).toBe(noUsername);
  });

  it('hồ sơ của tài khoản khác: không đổi phiên', () => {
    expect(withProfileIdentity(me, { ...profile, userId: 'u2' })).toBe(me);
  });
});
