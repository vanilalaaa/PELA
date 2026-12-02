import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { watchSessionStorage } from '@/core/infrastructure/storage/localStorageTokenStore'
import type { AdminMe } from '@/features/auth/application/types'
import { tokenStore } from '../container'
import { useUseCases } from '../useCases'
import { checkSession } from './checkSession'
import { useSession, type AdminSession } from './sessionStore'

const toSession = (me: AdminMe): AdminSession => ({ adminId: me.userId, fullName: me.fullName, email: me.email, avatarUrl: me.avatarUrl })

/**
 * Cầu nối giữa phiên (token + API) và trạng thái giao diện, đặt một lần trong Providers:
 * - khôi phục phiên khi mở app và khi bấm Thử lại (GET /admin/me);
 * - đăng xuất ở tab khác (sự kiện storage) thì tab này cũng đăng xuất;
 * - khi phiên mất (me thành null) thì xóa cache QueryClient để không lộ dữ liệu của phiên cũ.
 */
export function SessionBridge() {
  const { auth } = useUseCases()
  const queryClient = useQueryClient()
  const checkId = useSession((s) => s.checkId)

  useEffect(() => {
    let cancelled = false
    void checkSession(auth, () => tokenStore.clear()).then((result) => {
      if (cancelled) return
      const s = useSession.getState()
      switch (result.kind) {
        case 'signedIn':
          return s.signIn(toSession(result.me))
        case 'signedOut':
          return s.signOut()
        case 'expired':
          return s.signOut('expired')
        case 'inactive':
          return s.signOut('inactive')
        case 'forbidden':
          return s.forbid()
        case 'retry':
          return s.failCheck()
      }
    })
    return () => {
      cancelled = true
    }
  }, [auth, checkId])

  useEffect(
    () =>
      watchSessionStorage((tokens) => {
        if (tokens === null && useSession.getState().status === 'signedIn') useSession.getState().signOut()
      }),
    [],
  )

  useEffect(
    () =>
      useSession.subscribe((state, prev) => {
        if (prev.me && !state.me) queryClient.clear()
      }),
    [queryClient],
  )

  return null
}
