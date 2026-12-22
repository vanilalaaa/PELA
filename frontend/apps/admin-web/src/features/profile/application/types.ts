/** Hồ sơ của chính Admin đang đăng nhập (đọc từ `GET /admin/admins/{id của mình}`). */
export interface MyProfile {
  userId: string
  fullName: string
  email: string | null
  username: string | null
  avatarUrl: string | null
  /** Ngày tham gia (`createdAt`). */
  joinedAt: string
}

/** "Tài khoản đăng nhập": username nếu có, không thì email (GAP-117). */
export const loginAccountOf = (p: Pick<MyProfile, 'username' | 'email'>): string => p.username?.trim() || p.email || ''
