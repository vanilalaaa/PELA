import { toApiRequestError, type PelaClient } from '@pela/api-contract'
import { send } from '@/core/infrastructure/http/send'
import type { AdminMe, AuthRepository } from '../application/types'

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
      return { userId: me.userId, email: me.email, fullName: me.fullName, avatarUrl: me.avatarUrl ?? null, role: me.role, status: me.status }
    },
    async logout() {
      await send(() => client.POST('/auth/logout', { body: { allDevices: false } }))
    },
  }
}
