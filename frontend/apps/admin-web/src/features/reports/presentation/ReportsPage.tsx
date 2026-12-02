import { useTranslation } from 'react-i18next'
import { UserReportsView } from './UserReportsView'
import { useReportsParams } from './useReportsData'

/**
 * Báo lỗi và Report (UC-29): hai tab Report người dùng và Báo lỗi ứng dụng, mỗi tab có nhóm Chưa xử lý và Đã xử lý.
 * Tab, nhóm, bộ lọc và report đang mở nằm trên URL.
 */
export function ReportsPage() {
  const { t } = useTranslation()
  const { tab } = useReportsParams()
  return tab === 'app' ? <p className="px-7 py-6 text-gray-500">{t('pages.placeholder')}</p> : <UserReportsView />
}
