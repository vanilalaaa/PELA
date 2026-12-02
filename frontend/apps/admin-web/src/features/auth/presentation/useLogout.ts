import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { useSession } from '@/app/session/sessionStore'
import { useUseCases } from '@/app/useCases'

/** Đăng xuất: gọi /auth/logout, dù lỗi vẫn xóa token, xóa cache QueryClient, về /login (các tab khác thoát qua sự kiện storage). */
export function useLogout() {
  const { auth } = useUseCases()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return async () => {
    try {
      await auth.logout()
    } catch {
      // lỗi mạng hoặc 401: vẫn đăng xuất cục bộ
    } finally {
      useSession.getState().signOut()
      queryClient.clear()
      void navigate('/login', { replace: true })
    }
  }
}
