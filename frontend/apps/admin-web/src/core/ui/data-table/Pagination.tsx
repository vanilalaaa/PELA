import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '@/core/format'
import { cn } from '../lib/cn'
import { displayRange, lastPageOf, PAGE_SIZES, pageItems, type PageSize } from './pageMath'

const btn =
  'flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-full px-2 font-bold text-gray-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent'

/** Chân bảng: "Hiển thị {from}–{to} trên {total}", cỡ trang, trước/sau và số trang rút gọn. Tổng và trang cuối cùng một `total`. */
export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
}: {
  page: number
  pageSize: PageSize
  total: number
  onPage: (page: number) => void
  onPageSize: (size: PageSize) => void
}) {
  const { t } = useTranslation()
  const last = lastPageOf(total, pageSize)
  const { from, to } = displayRange(page, pageSize, total)
  return (
    <div className="flex shrink-0 items-center justify-between gap-4 border-t border-gray-200 bg-white px-5 py-3">
      <p className="text-body text-gray-700">{t('table.range', { from: formatNumber(from), to: formatNumber(to), total: formatNumber(total) })}</p>
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-body text-gray-700">
          {t('table.pageSize')}
          <select
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value) as PageSize)}
            className="h-9 cursor-pointer rounded-xl border-2 border-gray-200 bg-white px-2 font-bold text-gray-900 outline-none focus:border-blue-500"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {t('table.pageSizeOption', { count: size })}
              </option>
            ))}
          </select>
        </label>
        <nav aria-label={t('table.pagination')} className="flex items-center gap-1">
          <button type="button" className={btn} aria-label={t('table.prev')} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <CaretLeft aria-hidden="true" size={16} weight="bold" />
          </button>
          {pageItems(page, last).map((item) =>
            typeof item === 'number' ? (
              <button
                key={item}
                type="button"
                aria-label={t('table.page', { page: item })}
                aria-current={item === page ? 'page' : undefined}
                className={cn(btn, item === page && 'bg-blue-500 text-white hover:bg-blue-500')}
                onClick={() => onPage(item)}
              >
                {formatNumber(item)}
              </button>
            ) : (
              <span key={item} aria-hidden="true" className="px-1 text-gray-400">
                …
              </span>
            ),
          )}
          <button type="button" className={btn} aria-label={t('table.next')} disabled={page >= last} onClick={() => onPage(page + 1)}>
            <CaretRight aria-hidden="true" size={16} weight="bold" />
          </button>
        </nav>
      </div>
    </div>
  )
}
