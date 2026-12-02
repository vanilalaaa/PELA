const BASE = 'http://redirect.invalid'

const hasControl = (s: string) => [...s].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)

/**
 * Chỉ nhận đường dẫn nội bộ làm đích quay lại sau đăng nhập (chống open redirect). Không hợp lệ → "/".
 * Từ chối: không bắt đầu bằng một dấu "/", "//host", "/\host", URL tuyệt đối, "javascript:", ký tự điều khiển,
 * dạng mã hóa lén ("%2f%2f", "%5c"), và /login, /403 (tránh vòng lặp).
 */
export function safeRedirect(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || hasControl(value)) return '/'
  let decoded: string
  try {
    decoded = decodeURIComponent(value)
  } catch {
    return '/'
  }
  if (decoded.startsWith('//') || decoded.includes('\\') || hasControl(decoded)) return '/'
  let url: URL
  try {
    url = new URL(value, BASE)
  } catch {
    return '/'
  }
  if (url.origin !== BASE) return '/'
  if (/^\/(login|403)(\/|$)/.test(url.pathname)) return '/'
  return `${url.pathname}${url.search}${url.hash}`
}

/** Đường dẫn /login kèm đích quay lại (chỉ khi đích hợp lệ và không phải trang chủ). */
export function loginUrl(from?: string): string {
  const target = safeRedirect(from)
  return target === '/' ? '/login' : `/login?redirect=${encodeURIComponent(target)}`
}
