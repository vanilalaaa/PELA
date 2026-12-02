import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

/** document.title = "{Tiêu đề trang} · PELA Admin" (mẫu ở vi.json: app.titleTemplate). */
export function useDocumentTitle(title: string) {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = t('app.titleTemplate', { title })
  }, [t, title])
}
