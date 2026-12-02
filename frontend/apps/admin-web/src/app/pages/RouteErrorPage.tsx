import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/core/ui/error-state'

/** errorElement của router: lỗi khi hiển thị trang. "Thử lại" tải lại trang. */
export function RouteErrorPage() {
  const { t } = useTranslation()
  return (
    <ErrorState
      title={t('errors.route.title')}
      description={t('errors.route.description')}
      onRetry={() => window.location.reload()}
    />
  )
}
