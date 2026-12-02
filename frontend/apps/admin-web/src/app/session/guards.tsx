import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { loginUrl, safeRedirect } from '@/features/auth/application/safeRedirect'
import { FullPageError, FullPageLoading } from './FullPageStatus'
import { useSession } from './sessionStore'

/**
 * Bọc nhóm route của AdminLayout (UC-15, SEC-3):
 * - đang khôi phục phiên → màn chờ; không khôi phục được (mạng/5xx) → Thử lại;
 * - chưa đăng nhập → /login?redirect=<đường dẫn+query> (đăng nhập xong quay lại đúng trang);
 * - không phải Admin đang hoạt động → /403.
 */
export function RoleGuard() {
  const status = useSession((s) => s.status)
  const { pathname, search, hash } = useLocation()
  if (status === 'checking') return <FullPageLoading />
  if (status === 'error') return <FullPageError />
  if (status === 'forbidden') return <Navigate to="/403" replace />
  if (status === 'signedOut') return <Navigate to={loginUrl(`${pathname}${search}${hash}`)} replace />
  return <Outlet />
}

/** Bọc /login: đã đăng nhập thì chuyển về đích (query `redirect` nếu hợp lệ, không thì "/"). */
export function GuestGuard() {
  const status = useSession((s) => s.status)
  const [params] = useSearchParams()
  if (status === 'checking') return <FullPageLoading />
  if (status === 'signedIn') return <Navigate to={safeRedirect(params.get('redirect'))} replace />
  if (status === 'forbidden') return <Navigate to="/403" replace />
  return <Outlet />
}
