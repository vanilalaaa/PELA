import type { MyProfile } from './types'

/**
 * Hồ sơ của tôi (UC-17 bước 3): xem bằng `GET /admin/admins/{id}`, sửa họ tên bằng `PATCH /admin/me`, đổi ảnh bằng
 * `POST /account/avatar` (đều có trong openapi). Chỉ họ tên và ảnh; không có mật khẩu (AS-15).
 */
export interface ProfilePort {
  get(adminId: string): Promise<MyProfile>
  updateName(fullName: string): Promise<{ fullName: string }>
  uploadAvatar(file: Blob): Promise<{ avatarUrl: string | null }>
}
