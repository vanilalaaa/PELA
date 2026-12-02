import { CircleNotch } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/core/ui/error-state'
import { useSession } from './sessionStore'

/** Màn chờ toàn trang khi đang khôi phục phiên. */
export function FullPageLoading() {
  const { t } = useTranslation()
  return (
    <output className="flex min-h-screen items-center justify-center gap-3 font-bold text-gray-500">
      <CircleNotch aria-hidden="true" size={24} weight="bold" className="animate-spin" />
      {t('session.checking')}
    </output>
  )
}

/** Không khôi phục được phiên vì mất mạng hoặc lỗi máy chủ: giữ token, cho Thử lại. */
export function FullPageError() {
  const recheck = useSession((s) => s.recheck)
  return (
    <main className="flex min-h-screen items-center justify-center">
      <ErrorState onRetry={recheck} />
    </main>
  )
}
