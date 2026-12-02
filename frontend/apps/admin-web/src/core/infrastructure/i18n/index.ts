import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import vi from './locales/vi.json'

/**
 * i18n của admin-web: R1.0 chỉ có tiếng Việt. Mọi chữ hiển thị (kể cả aria-label, document.title) lấy từ
 * vi.json qua t('...'); không viết chuỗi cứng trong component (test noHardcodedText chặn).
 */
export const DEFAULT_LANGUAGE = 'vi' as const

let initialized = false

/** Gọi một lần ở composition root (app/container.ts) và ở test setup. */
export function initI18n() {
  if (initialized) return i18n
  initialized = true
  void i18n.use(initReactI18next).init({
    resources: { vi: { translation: vi } },
    lng: DEFAULT_LANGUAGE,
    fallbackLng: DEFAULT_LANGUAGE,
    interpolation: { escapeValue: false },
    returnNull: false,
  })
  return i18n
}

export { i18n }
