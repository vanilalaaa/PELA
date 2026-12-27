import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { isIsoDate, isPeriod, periodRange, validateDateRange, type Period } from '@/core/format'
import { clampPage, DEFAULT_PAGE_SIZE, PAGE_SIZES, type PageSize } from '@/core/ui/data-table/pageMath'

export type SortDir = 'asc' | 'desc'
export interface Sort {
  field: string
  dir: SortDir
}

/** Khai báo từng trang: trường được sắp xếp, sắp xếp mặc định, bộ lọc `select` (khóa → giá trị hợp lệ), có khoảng ngày hay không. */
export interface TableUrlSchema {
  sortable?: readonly string[]
  defaultSort?: Sort
  /** Giá trị hợp lệ là danh sách đóng, hoặc `RegExp` khi giá trị động (vd. id Admin): giá trị không khớp bị bỏ. */
  selects?: Record<string, readonly string[] | RegExp>
  /** Khoảng ngày dùng hai khóa URL `from` và `to` (yyyy-mm-dd). */
  dateRange?: boolean
  /** Kỳ nhanh Ngày/Tuần/Tháng/Năm (khóa URL `period`); cần `dateRange`. */
  period?: boolean
}

export interface TableState {
  /** Đã trim; rỗng nghĩa là không tìm. */
  q: string
  selects: Record<string, string | null>
  from: string | null
  to: string | null
  /** Kỳ đang chọn; null khi không chọn hoặc khoảng ngày không còn khớp kỳ (Admin sửa ngày, hoặc sang ngày mới). */
  period: Period | null
  sort: Sort | null
  page: number
  pageSize: PageSize
}

const RESERVED = ['q', 'sort', 'page', 'pageSize', 'from', 'to', 'period']

/** Đọc trạng thái bảng từ URL; giá trị không hợp lệ bị bỏ và dùng mặc định. */
export function parseTableState(params: URLSearchParams, schema: TableUrlSchema = {}): TableState {
  const selects: Record<string, string | null> = {}
  for (const [key, options] of Object.entries(schema.selects ?? {})) {
    const value = params.get(key)
    const valid = value !== null && (options instanceof RegExp ? options.test(value) : options.includes(value))
    selects[key] = valid ? value : null
  }

  let sort: Sort | null = schema.defaultSort ?? null
  const rawSort = params.get('sort')
  if (rawSort) {
    const [field, dir] = rawSort.split(':')
    if (field && (dir === 'asc' || dir === 'desc') && schema.sortable?.includes(field)) sort = { field, dir }
  }

  const rawPage = Number(params.get('page'))
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1
  const rawSize = Number(params.get('pageSize'))
  const pageSize = (PAGE_SIZES as readonly number[]).includes(rawSize) ? (rawSize as PageSize) : DEFAULT_PAGE_SIZE

  let from = schema.dateRange && isIsoDate(params.get('from')) ? params.get('from') : null
  let to = schema.dateRange && isIsoDate(params.get('to')) ? params.get('to') : null
  // Khoảng ngày sai (từ > đến, ngày tương lai) coi như giá trị sai: bỏ cả hai, dùng mặc định.
  if (validateDateRange(from, to) !== null) {
    from = null
    to = null
  }

  // Kỳ chỉ đứng khi khoảng ngày vẫn đúng bằng khoảng của kỳ tính từ hôm nay; sai (sửa tay, mở lại sang ngày khác) thì bỏ kỳ, giữ ngày.
  const rawPeriod = params.get('period')
  let period: Period | null = null
  if (schema.dateRange && schema.period && isPeriod(rawPeriod) && from && to) {
    const range = periodRange(rawPeriod)
    if (range.from === from && range.to === to) period = rawPeriod
  }

  return { q: (params.get('q') ?? '').trim(), selects, from, to, period, sort, page, pageSize }
}

const sameSort = (a: Sort | null, b: Sort | null) => a?.field === b?.field && a?.dir === b?.dir

export interface TableUrl {
  state: TableState
  /** Có ô tìm hoặc bộ lọc đang áp dụng (không tính sắp xếp và phân trang). */
  hasFilters: boolean
  /** Ô tìm: `replace` (đang gõ), về trang 1. */
  setQ: (q: string) => void
  setSelect: (key: string, value: string | null) => void
  /** Sửa khoảng ngày bằng tay: bỏ chọn kỳ. */
  setRange: (from: string | null, to: string | null) => void
  /** Chọn kỳ nhanh: đặt khoảng ngày của kỳ và ghi `period`; `null` bỏ kỳ và xóa khoảng ngày. */
  setPeriod: (period: Period | null) => void
  /** Bấm tiêu đề cột: tăng → giảm → sắp xếp mặc định của trang. */
  toggleSort: (field: string) => void
  setPage: (page: number) => void
  setPageSize: (size: PageSize) => void
  /** Xóa ô tìm và mọi bộ lọc, về trang 1 (giữ sắp xếp và cỡ trang). */
  clearFilters: () => void
  /** Trang vượt trang cuối do dữ liệu đổi: `replace` về trang cuối. */
  clampTo: (total: number) => void
}

/**
 * Trạng thái bảng nằm trên URL (q, bộ lọc, sort, page, pageSize): tải lại hoặc Back giữ nguyên. Giá trị mặc định
 * không ghi lên URL. Đổi bộ lọc, trang, sắp xếp, cỡ trang → đẩy lịch sử; gõ tìm và clamp → thay thế.
 */
export function useTableUrlState(schema: TableUrlSchema = {}): TableUrl {
  const [params, setParams] = useSearchParams()
  const state = useMemo(() => parseTableState(params, schema), [params, schema])
  const hasFilters = state.q !== '' || Object.values(state.selects).some((v) => v !== null) || state.from !== null || state.to !== null

  /** Ghi lại các khóa theo `next` (null/mặc định → xóa), giữ nguyên khóa lạ ngoài bảng. */
  const write = useCallback(
    (change: (s: TableState) => TableState, replace: boolean) => {
      setParams(
        (prev) => {
          const cur = parseTableState(prev, schema)
          const next = change(cur)
          const out = new URLSearchParams(prev)
          for (const key of [...RESERVED, ...Object.keys(schema.selects ?? {})]) out.delete(key)
          if (next.q) out.set('q', next.q)
          for (const [key, value] of Object.entries(next.selects)) if (value) out.set(key, value)
          if (next.from) out.set('from', next.from)
          if (next.to) out.set('to', next.to)
          if (next.period) out.set('period', next.period)
          if (next.sort && !sameSort(next.sort, schema.defaultSort ?? null)) out.set('sort', `${next.sort.field}:${next.sort.dir}`)
          if (next.page > 1) out.set('page', String(next.page))
          if (next.pageSize !== DEFAULT_PAGE_SIZE) out.set('pageSize', String(next.pageSize))
          return out
        },
        { replace },
      )
    },
    [schema, setParams],
  )

  return {
    state,
    hasFilters,
    setQ: (q) => write((s) => ({ ...s, q: q.trim(), page: 1 }), true),
    setSelect: (key, value) => write((s) => ({ ...s, selects: { ...s.selects, [key]: value }, page: 1 }), false),
    // Khoảng ngày sai không ghi lên URL (nơi nhập báo lỗi và giữ kết quả của bộ lọc hợp lệ gần nhất).
    setRange: (from, to) => {
      if (validateDateRange(from, to) === null) write((s) => ({ ...s, from, to, period: null, page: 1 }), false)
    },
    setPeriod: (period) => write((s) => (period ? { ...s, ...periodRange(period), period, page: 1 } : { ...s, from: null, to: null, period: null, page: 1 }), false),
    toggleSort: (field) =>
      write((s) => {
        let sort: Sort | null
        if (s.sort?.field !== field) sort = { field, dir: 'asc' }
        else if (s.sort.dir === 'asc') sort = { field, dir: 'desc' }
        else sort = schema.defaultSort && schema.defaultSort.field !== field ? schema.defaultSort : { field, dir: 'asc' }
        return { ...s, sort, page: 1 }
      }, false),
    setPage: (page) => write((s) => ({ ...s, page: Math.max(1, page) }), false),
    setPageSize: (pageSize) => write((s) => ({ ...s, pageSize, page: 1 }), false),
    clearFilters: () =>
      write((s) => ({ ...s, q: '', selects: Object.fromEntries(Object.keys(s.selects).map((k) => [k, null])), from: null, to: null, period: null, page: 1 }), false),
    clampTo: (total) => {
      if (state.page !== clampPage(state.page, total, state.pageSize)) write((s) => ({ ...s, page: clampPage(s.page, total, s.pageSize) }), true)
    },
  }
}
