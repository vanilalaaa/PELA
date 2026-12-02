import { useTranslation } from 'react-i18next'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { PlaceholderPage } from '@/core/ui/placeholder-page'

/** Trang đăng nhập (đợt 2 dựng form và xác thực). Nằm ngoài AdminLayout: không có Sidebar và Topbar. */
export function LoginPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('pages.login'))
  return <PlaceholderPage titleKey="pages.login" />
}
