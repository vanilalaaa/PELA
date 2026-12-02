import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '@/core/format'
import { Button } from '../button'

/** Thanh hành động khi đang chọn nhiều dòng: "Đã chọn {n}", nút của trang (`children`) và "Bỏ chọn". */
export function BulkActionBar({ count, onClear, children }: { count: number; onClear: () => void; children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <section aria-label={t('table.bulkBar')} className="flex shrink-0 items-center gap-3 border-b border-blue-200 bg-blue-50 px-5 py-2.5">
      <p aria-live="polite" className="font-extrabold text-blue-700">
        {t('table.selected', { count: formatNumber(count) })}
      </p>
      <div className="flex items-center gap-2">{children}</div>
      <Button variant="ghost" size="sm" className="ml-auto" onClick={onClear}>
        {t('table.clearSelection')}
      </Button>
    </section>
  )
}
