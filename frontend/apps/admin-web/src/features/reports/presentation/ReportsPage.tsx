import { AppReportsView } from './AppReportsView'
import { UserReportsView } from './UserReportsView'
import { useReportsParams } from './useReportsData'

/**
 * Báo lỗi và Report (UC-29): hai tab Report người dùng và Báo lỗi ứng dụng, mỗi tab có nhóm Chưa xử lý và Đã xử lý.
 * Tab, nhóm, bộ lọc và report đang mở nằm trên URL.
 */
export function ReportsPage() {
  const { tab } = useReportsParams()
  return tab === 'app' ? <AppReportsView /> : <UserReportsView />
}
