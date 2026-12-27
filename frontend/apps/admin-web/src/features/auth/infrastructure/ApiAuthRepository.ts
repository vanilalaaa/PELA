import { toApiRequestError, type PelaClient } from '@pela/api-contract'
import { send } from '@/core/infrastructure/http/send'
import type { AdminMe, AuthRepository } from '../application/types'

/** Đã là URL hiển thị được (URL ký tạm của Storage, hoặc blob/data ở chế độ mock), không phải đường dẫn tệp trong bucket. */
const isDisplayUrl = (value: string) => /^(https?:|blob:|data:)/i.test(value)

/** Hiện thực AuthRepository qua createPelaClient (openapi: /auth/login, /admin/me, /auth/logout). */
export function createApiAuthRepository(client: PelaClient): AuthRepository {
  return {
    async login(email, password) {
      const data = await send(() => client.POST('/auth/login', { body: { email, password } }))
      if (!data) throw toApiRequestError(502, null)
      return { accessToken: data.accessToken, refreshToken: data.refreshToken }
    },
    async getMe(): Promise<AdminMe> {
      const me = await send(() => client.GET('/admin/me'))
      if (!me) throw toApiRequestError(502, null)
      let avatarUrl = me.avatarUrl ?? null
      if (avatarUrl && !isDisplayUrl(avatarUrl)) {
        // API-95: `/admin/me` trả đường dẫn tệp trong bucket riêng tư, chưa ký. Lấy URL ký tạm từ danh bạ Admin (nguồn của trang
        // Hồ sơ); không lấy được thì bỏ ảnh để Topbar hiện chữ cái, không hiện ảnh vỡ.
        avatarUrl = await client
          .GET('/admin/admins/{adminId}', { params: { path: { adminId: me.userId } } })
          .then((r) => r.data?.admin.avatarUrl ?? null)
          .catch(() => null)
        if (avatarUrl && !isDisplayUrl(avatarUrl)) avatarUrl = null
      }
      return { userId: me.userId, email: me.email, fullName: me.fullName, avatarUrl, role: me.role, status: me.status }
    },
    async logout() {
      await send(() => client.POST('/auth/logout', { body: { allDevices: false } }))
    },
  }
}
