import { isPublicAuthPath, type Middleware } from '@pela/api-contract'

export type BlockedReason = 'notAdmin' | 'inactive'

/**
 * Phát hiện 403 giữa phiên: `ADMIN_REQUIRED` (không còn là Admin đang hoạt động → /403) hoặc tài khoản bị đình chỉ/chờ
 * xóa (về /login kèm "Tài khoản không hoạt động"). Bỏ qua /auth/* công khai (login có 403 riêng, xử lý ở form).
 * Chỉ đọc bản sao của response nên người gọi vẫn nhận lỗi bình thường.
 */
export function createBlockedMiddleware(onBlocked: (reason: BlockedReason) => void): Middleware {
  return {
    async onResponse({ response, schemaPath }) {
      if (response.status !== 403 || isPublicAuthPath(schemaPath)) return undefined
      const body: unknown = await response
        .clone()
        .json()
        .catch(() => null)
      const code = (body as { error?: { code?: unknown } } | null)?.error?.code
      if (code === 'ADMIN_REQUIRED') onBlocked('notAdmin')
      else if (code === 'ACCOUNT_SUSPENDED' || code === 'ACCOUNT_PENDING_DELETION') onBlocked('inactive')
      return undefined
    },
  }
}
