import { WarningCircle } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Button } from './button'
import { cn } from './lib/cn'

/** Lỗi tải dữ liệu: nói điều đã xảy ra và có "Thử lại". `retrying` khóa nút và báo đang thử lại; `className` cho khung nhỏ (ví dụ trong thẻ biểu đồ). */
export function ErrorState({
  title,
  description,
  onRetry,
  retrying = false,
  className,
}: {
  title?: string
  description?: string
  onRetry?: () => void
  retrying?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div role="alert" data-slot="error-state" className={cn('flex flex-col items-center gap-3 px-6 py-16 text-center', className)}>
      <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-coral-100 text-coral-700">
        <WarningCircle size={32} weight="bold" />
      </span>
      <h2 className="font-display text-heading font-bold text-gray-900">{title ?? t('state.error.title')}</h2>
      <p className="max-w-md text-gray-700">{description ?? t('state.error.description')}</p>
      {onRetry ? (
        <Button variant="secondary" className="mt-2" onClick={onRetry} disabled={retrying} aria-busy={retrying}>
          {retrying ? t('state.error.retrying') : t('common.retry')}
        </Button>
      ) : null}
    </div>
  )
}
