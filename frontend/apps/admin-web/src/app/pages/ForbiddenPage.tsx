import { LockKey } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useSession } from '@/app/session/sessionStore'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { Button } from '@/core/ui/button'
import { EmptyState } from '@/core/ui/empty-state'

/**
 * 403 (UC-15 E2): chỉ dành cho tài khoản không phải Admin (R1.0 chỉ có một vai trò Admin). Đứng ngoài AdminLayout
 * như /login; xóa phiên khi vào trang; nút chính đưa về /login để đăng nhập bằng tài khoản khác.
 */
export function ForbiddenPage() {
  const { t } = useTranslation()
  const signOut = useSession((s) => s.signOut)
  useDocumentTitle(t('pages.forbidden'))
  useEffect(() => signOut(), [signOut])
  return (
    <main className="flex min-h-screen items-center justify-center bg-blue-50">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-sm">
        <EmptyState
          headingAs="h1"
          icon={LockKey}
          title={t('errors.forbidden.title')}
          description={t('errors.forbidden.description')}
          action={
            <Button asChild>
              <Link to="/login">{t('errors.forbidden.action')}</Link>
            </Button>
          }
        />
      </div>
    </main>
  )
}
