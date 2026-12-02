import { i18n } from '@/core/infrastructure/i18n'

/** Test lấy chữ từ vi.json qua i18n (không viết chuỗi cứng tiếng Việt trong test). */
export const vi = (key: string, options?: Record<string, unknown>): string => i18n.t(key, options)
