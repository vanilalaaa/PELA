import type { TokenStore } from '@pela/api-contract'
import { isActiveAdmin, NotAdminError, type AdminMe, type AuthRepository } from './types'

export interface AuthUseCases {
  /** Đăng nhập: login → lưu token → GET /admin/me. Không phải Admin đang hoạt động thì xóa token và ném NotAdminError. */
  login(email: string, password: string): Promise<AdminMe>
  /** Khôi phục phiên khi mở app: không có token → null; có thì GET /admin/me (lỗi ném lên cho RoleGuard xử lý). */
  loadSession(): Promise<AdminMe | null>
  /** Đăng xuất: gọi /auth/logout (nếu có phiên); dù lỗi vẫn xóa token. */
  logout(): Promise<void>
}

export function createAuthUseCases(repo: AuthRepository, tokenStore: TokenStore): AuthUseCases {
  const verified = async (): Promise<AdminMe> => {
    try {
      const me = await repo.getMe()
      if (!isActiveAdmin(me)) throw new NotAdminError()
      return me
    } catch (error) {
      // 403 ADMIN_REQUIRED (E2) hoặc hồ sơ không phải Admin: không giữ token của tài khoản này.
      if (error instanceof NotAdminError || (error as { code?: string } | null)?.code === 'ADMIN_REQUIRED') await tokenStore.clear()
      throw error
    }
  }

  return {
    async login(email, password) {
      const tokens = await repo.login(email, password)
      await tokenStore.set(tokens)
      try {
        return await verified()
      } catch (error) {
        // Mọi lỗi sau khi đã nhận token đều không để lại phiên nửa vời.
        await tokenStore.clear()
        throw error
      }
    },
    async loadSession() {
      if (!(await tokenStore.get())) return null
      return verified()
    },
    async logout() {
      try {
        if (await tokenStore.get()) await repo.logout()
      } catch {
        // lỗi mạng hoặc 401: vẫn đăng xuất cục bộ
      } finally {
        await tokenStore.clear()
      }
    },
  }
}
