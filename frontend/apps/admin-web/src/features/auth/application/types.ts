import type { SessionTokens } from '@pela/api-contract'

/** Hồ sơ Admin hiện tại (GET /admin/me, schema `Me`). */
export interface AdminMe {
  userId: string
  email: string
  fullName: string
  avatarUrl: string | null
  role: 'learner' | 'admin'
  status: 'unverified' | 'active' | 'suspended' | 'pending_deletion'
}

/** Chỉ Admin đang hoạt động mới được vào portal (UC-15 bước 2, SEC-3). */
export const isActiveAdmin = (me: Pick<AdminMe, 'role' | 'status'>) => me.role === 'admin' && me.status === 'active'

/** Port gọi backend cho xác thực Admin (hiện thực: ApiAuthRepository; chế độ mock chạy trên server giả `mockAuthServer`). */
export interface AuthRepository {
  /** POST /auth/login. Lỗi ném ApiRequestError. */
  login(email: string, password: string): Promise<SessionTokens>
  /** GET /admin/me. Không phải Admin đang hoạt động thì 403 ADMIN_REQUIRED. */
  getMe(): Promise<AdminMe>
  /** POST /auth/logout (chỉ thiết bị hiện tại). */
  logout(): Promise<void>
}

/** Admin vừa xác thực nhưng không phải Admin đang hoạt động (UC-15 E2). */
export class NotAdminError extends Error {
  constructor() {
    super('Account is not an active admin')
    this.name = 'NotAdminError'
  }
}
