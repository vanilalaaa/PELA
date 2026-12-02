import { MagnifyingGlass, Tray, type Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './button'

interface Common {
  /** Cấp tiêu đề: h2 trong trang, h1 khi là trang riêng (403, 404 ngoài layout). */
  headingAs?: 'h1' | 'h2'
}

/**
 * Hai biến thể:
 * - `empty`: chưa có dữ liệu; biểu tượng trung tính (Tray), hành động tùy trang (mặc định không có nút).
 * - `noResults`: tìm/lọc không ra kết quả; chữ cố định, nút "Xóa bộ lọc".
 * Không dùng "Thử lại" ở đây (đó là việc của ErrorState).
 */
export type EmptyStateProps =
  | (Common & { variant?: 'empty'; icon?: Icon; title?: string; description?: string; action?: ReactNode })
  | (Common & { variant: 'noResults'; onClearFilters: () => void })

export function EmptyState(props: EmptyStateProps) {
  const { t } = useTranslation()
  const Heading = props.headingAs ?? 'h2'
  const isNoResults = props.variant === 'noResults'
  const IconComponent = isNoResults ? MagnifyingGlass : (props.icon ?? Tray)
  const title = isNoResults ? t('state.noResults.title') : (props.title ?? t('state.empty.title'))
  const description = isNoResults ? t('state.noResults.description') : (props.description ?? t('state.empty.description'))
  const action = isNoResults ? (
    <Button variant="secondary" onClick={props.onClearFilters}>
      {t('state.noResults.clear')}
    </Button>
  ) : (
    props.action
  )
  return (
    <div data-slot="empty-state" className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-gray-100 text-gray-500">
        <IconComponent size={32} weight="bold" />
      </span>
      <Heading className="font-display text-heading font-bold text-gray-900">{title}</Heading>
      <p className="max-w-md text-gray-700">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
