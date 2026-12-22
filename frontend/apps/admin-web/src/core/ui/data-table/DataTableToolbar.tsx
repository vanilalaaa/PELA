import { MagnifyingGlass } from '@phosphor-icons/react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PERIODS, todayVn, validateDateRange, type DateRangeError, type Period } from '@/core/format'
import type { TableUrl } from '@/core/hooks/useTableUrlState'
import { Button } from '../button'
import { Input } from '../input'
import { errorId } from '../lib/ids'
import { cn } from '../lib/cn'

export const SEARCH_DEBOUNCE_MS = 300

export interface SelectFilter {
  key: string
  /** Nhãn cho trình đọc màn hình và lựa chọn "tất cả" (vd. "Trạng thái"). */
  label: string
  allLabel: string
  options: { value: string; label: string }[]
  /** Nhóm lựa chọn (`<optgroup>`) đặt sau các lựa chọn rời; dùng khi danh sách dài và có tiêu đề nhóm. */
  groups?: { label: string; options: { value: string; label: string }[] }[]
}

const selectClass = 'h-12 cursor-pointer rounded-input border-2 border-gray-200 bg-white px-3 font-semibold text-gray-900 outline-none focus:border-blue-500'

/**
 * Thanh lọc phía trên bảng: ô tìm (debounce 300 ms, `replace`), select, khoảng ngày; "Xóa bộ lọc" chỉ hiện khi có bộ
 * lọc. Mọi giá trị nằm trên URL (`useTableUrlState`); `children` là vùng nút của trang (bên phải).
 */
export function DataTableToolbar({
  url,
  searchLabel,
  selects = [],
  dateRange = false,
  periods = false,
  periodOptions = PERIODS,
  leading,
  dateLabels,
  children,
}: {
  url: TableUrl
  /** Nhãn ô tìm; bỏ trống thì không có ô tìm (trang không tìm theo chữ, vd. Report). */
  searchLabel?: string
  selects?: SelectFilter[]
  dateRange?: boolean
  /** Nút kỳ nhanh Ngày / Tuần / Tháng / Năm đặt khoảng ngày (cần `dateRange` và `period` ở schema của trang). */
  periods?: boolean
  /** Các kỳ hiện ra khi `periods` (mặc định cả bốn; Nhật ký chỉ có Tuần / Tháng / Năm). */
  periodOptions?: readonly Period[]
  /** Điều khiển riêng của trang đặt trước các bộ lọc (vd. chọn Admin). */
  leading?: ReactNode
  /** Nhãn của hai ô ngày khi cần nói rõ ngày nào (vd. "Đăng ký từ ngày"); mặc định "Từ ngày" / "Đến ngày". */
  dateLabels?: { from: string; to: string }
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const { state } = url
  const id = useId()

  // Ô tìm giữ chữ đang gõ cục bộ; đồng bộ lại khi URL đổi từ ngoài (Back, Xóa bộ lọc).
  const [draft, setDraft] = useState(state.q)
  const [synced, setSynced] = useState(state.q)
  if (synced !== state.q) {
    setSynced(state.q)
    setDraft(state.q)
  }
  const { setQ } = url
  useEffect(() => {
    if (draft.trim() === state.q) return undefined
    const timer = window.setTimeout(() => setQ(draft), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [draft, state.q, setQ])

  // Khoảng ngày: giữ giá trị đang nhập cục bộ. Sai thì chỉ báo lỗi dưới ô, không ghi lên URL (nên không gọi API và
  // bảng giữ kết quả của bộ lọc hợp lệ gần nhất). Đồng bộ lại khi URL đổi từ ngoài (Back, Xóa bộ lọc).
  const [dates, setDates] = useState({ from: state.from ?? '', to: state.to ?? '' })
  const [rangeError, setRangeError] = useState<DateRangeError | null>(null)
  const [syncedRange, setSyncedRange] = useState(`${state.from}|${state.to}`)
  if (syncedRange !== `${state.from}|${state.to}`) {
    setSyncedRange(`${state.from}|${state.to}`)
    setDates({ from: state.from ?? '', to: state.to ?? '' })
    setRangeError(null)
  }
  const changeDates = (next: { from: string; to: string }) => {
    setDates(next)
    const error = validateDateRange(next.from || null, next.to || null)
    setRangeError(error)
    if (!error) url.setRange(next.from || null, next.to || null)
  }
  const clearAll = () => {
    setDates({ from: '', to: '' })
    setRangeError(null)
    url.clearFilters()
  }

  const rangeId = `${id}-range`
  return (
    <search aria-label={t('table.filters')} className="mb-4 flex shrink-0 flex-wrap items-start gap-3">
      {searchLabel ? (
        <div className="relative w-80 max-w-full">
          <MagnifyingGlass aria-hidden="true" size={20} weight="bold" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-gray-400" />
          <Input type="search" aria-label={searchLabel} placeholder={searchLabel} value={draft} onChange={(e) => setDraft(e.target.value)} className="pl-11" />
        </div>
      ) : null}
      {leading}
      {selects.map((s) => (
        <select
          key={s.key}
          aria-label={s.label}
          value={state.selects[s.key] ?? ''}
          onChange={(e) => url.setSelect(s.key, e.target.value || null)}
          className={selectClass}
        >
          <option value="">{s.allLabel}</option>
          {s.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
          {s.groups?.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      ))}
      {dateRange && periods ? (
        <div role="group" aria-label={t('table.period.label')} className="flex h-12 items-center gap-1 rounded-full bg-gray-100 p-1">
          {periodOptions.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={state.period === p}
              title={t(`table.period.hint.${p}`)}
              onClick={() => url.setPeriod(state.period === p ? null : p)}
              className={cn(
                'h-full cursor-pointer rounded-full px-4 font-display font-bold transition-colors',
                state.period === p ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-900',
              )}
            >
              {t(`table.period.${p}`)}
            </button>
          ))}
        </div>
      ) : null}
      {dateRange ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Input
              type="date"
              aria-label={dateLabels?.from ?? t('table.dateFrom')}
              aria-describedby={rangeError ? errorId(rangeId) : undefined}
              invalid={rangeError !== null}
              max={todayVn()}
              value={dates.from}
              onChange={(e) => changeDates({ ...dates, from: e.target.value })}
              className="w-44"
            />
            <span aria-hidden="true" className="text-gray-400">
              –
            </span>
            <Input
              type="date"
              aria-label={dateLabels?.to ?? t('table.dateTo')}
              aria-describedby={rangeError ? errorId(rangeId) : undefined}
              invalid={rangeError !== null}
              max={todayVn()}
              value={dates.to}
              onChange={(e) => changeDates({ ...dates, to: e.target.value })}
              className="w-44"
            />
          </div>
          {rangeError ? (
            <p id={errorId(rangeId)} role="alert" className="text-caption font-bold text-coral-700">
              {t(`table.rangeError.${rangeError}`)}
            </p>
          ) : null}
        </div>
      ) : null}
      {url.hasFilters || rangeError ? (
        <Button variant="ghost" className="h-12" onClick={clearAll}>
          {t('state.noResults.clear')}
        </Button>
      ) : null}
      {children ? <div className="ml-auto flex items-center gap-3">{children}</div> : null}
    </search>
  )
}
