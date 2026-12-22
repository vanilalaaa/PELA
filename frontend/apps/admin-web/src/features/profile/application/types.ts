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
