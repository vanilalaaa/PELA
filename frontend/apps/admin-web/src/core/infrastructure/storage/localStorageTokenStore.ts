import type { SessionTokens, TokenStore } from '@pela/api-contract'

/** Khóa lưu phiên Admin. Phiên luôn được giữ ở localStorage tới khi đăng xuất hoặc refresh token hết hạn. */
export const SESSION_STORAGE_KEY = 'pela.admin.session'

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function parse(raw: string | null): SessionTokens | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const { accessToken, refreshToken } = value as Record<string, unknown>
    return typeof accessToken === 'string' && typeof refreshToken === 'string' ? { accessToken, refreshToken } : null
  } catch {
    return null
  }
}

/**
 * TokenStore bằng localStorage. **Luôn đọc từ localStorage, không giữ bản sao trong bộ nhớ**, để mọi tab thấy
 * cùng một cặp token (refresh token của Supabase xoay vòng: tab giữ bản cũ sẽ làm hỏng phiên).
 * Rủi ro: mã JavaScript chạy được trong trang (XSS) đọc được token; xem AGENTS admin-web.
 */
export function createLocalStorageTokenStore(storage: StorageLike = window.localStorage): TokenStore {
  return {
    async get() {
      try {
        return parse(storage.getItem(SESSION_STORAGE_KEY))
      } catch {
        return null
      }
    },
    async set(tokens) {
      storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }))
    },
    async clear() {
      try {
        storage.removeItem(SESSION_STORAGE_KEY)
      } catch {
        // storage bị chặn: coi như đã xóa
      }
    },
  }
}

/**
 * Lắng nghe thay đổi phiên từ tab khác (sự kiện `storage`, chỉ bắn ở tab khác). `null` = phiên đã bị xóa
 * (đăng xuất ở tab khác, hoặc storage bị xóa sạch). Trả hàm hủy đăng ký.
 */
export function watchSessionStorage(
  onChange: (tokens: SessionTokens | null) => void,
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
): () => void {
  const listener = (event: Event) => {
    const e = event as StorageEvent
    if (e.key !== null && e.key !== SESSION_STORAGE_KEY) return
    onChange(e.key === null ? null : parse(e.newValue))
  }
  target.addEventListener('storage', listener)
  return () => target.removeEventListener('storage', listener)
}
