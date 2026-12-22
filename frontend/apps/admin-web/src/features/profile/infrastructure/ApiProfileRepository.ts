import type { PelaClient } from '@pela/api-contract'
import { sendRequired } from '@/core/infrastructure/http/send'
import type { ProfilePort } from '../application/ports'

/** Hồ sơ của tôi qua `/admin/admins/{id}`, `PATCH /admin/me` và `POST /account/avatar` (openapi). */
export function createApiProfileRepository(client: PelaClient): ProfilePort {
  return {
    async get(adminId) {
      const { admin } = await sendRequired(() => client.GET('/admin/admins/{adminId}', { params: { path: { adminId } } }))
      return {
        userId: admin.userId,
        fullName: admin.fullName?.trim() || admin.email || admin.userId,
        email: admin.email ?? null,
        username: admin.username ?? null,
        avatarUrl: admin.avatarUrl ?? null,
        joinedAt: admin.createdAt,
      }
    },
    async updateName(fullName) {
      const row = await sendRequired(() => client.PATCH('/admin/me', { body: { fullName } }))
      return { fullName: row.fullName?.trim() || fullName }
    },
    async uploadAvatar(file) {
      const account = await sendRequired(() =>
        client.POST('/account/avatar', {
          body: { file: '' },
          // multipart/form-data: openapi-fetch bỏ Content-Type để trình duyệt tự gắn boundary khi body là FormData.
          bodySerializer: () => {
            const form = new FormData()
            form.append('file', file)
            return form
          },
        }),
      )
      return { avatarUrl: account.avatarUrl ?? null }
    },
  }
}
