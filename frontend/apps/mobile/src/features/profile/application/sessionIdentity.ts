import type { Profile } from './types';

/** Phần nhận diện của tài khoản trong phiên (`/me`) mà hồ sơ có thể cập nhật: tên, username, ảnh đại diện. */
export interface SessionIdentity {
  userId: string;
  fullName: string;
  username?: string | null;
  avatarUrl?: string | null;
}

/**
 * Chép tên, username và ảnh đại diện của hồ sơ vừa tải từ server vào tài khoản trong phiên, để Trang chủ hiện đúng ngay sau khi
 * sửa hồ sơ (phiên chỉ gọi `/me` lúc mở app). Hồ sơ của tài khoản khác, hoặc không có gì đổi, thì trả nguyên `me` (cùng tham
 * chiếu, để không vẽ lại).
 */
export function withProfileIdentity<M extends SessionIdentity>(me: M, profile: Pick<Profile, 'userId' | 'fullName' | 'username' | 'avatarUrl'>): M {
  if (me.userId !== profile.userId) return me;
  const same = me.fullName === profile.fullName && (me.username ?? null) === profile.username && (me.avatarUrl ?? null) === profile.avatarUrl;
  if (same) return me;
  return { ...me, fullName: profile.fullName, username: profile.username, avatarUrl: profile.avatarUrl };
}
