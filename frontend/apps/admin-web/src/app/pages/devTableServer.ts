import devTable from '@pela/fixtures/mock/dev-table.json'
import { normalizeVi, toApiDateRange } from '@/core/format'
import type { Sort } from '@/core/hooks/useTableUrlState'

/** Kho mẫu 126 dòng cho trang demo bảng: giả lập server (lọc, sắp xếp, phân trang) và độ trễ. Chỉ dùng ở /dev. */
export interface DemoRow {
  id: string
  name: string
  email: string
  status: 'active' | 'suspended'
  createdAt: string
  note: string
}

// Họ, tên và ghi chú mẫu nằm ở @pela/fixtures/mock/dev-table.json (chữ hiển thị không viết trong mã nguồn).
const FIRST = devTable.firstNames
const LAST = devTable.lastNames

export const DEMO_ROWS: DemoRow[] = Array.from({ length: 126 }, (_, i) => {
  const name = `${LAST[i % LAST.length]} ${FIRST[(i * 3) % FIRST.length]} ${FIRST[(i * 7 + 1) % FIRST.length]}`
  const day = 1 + (i % 28)
  const month = 1 + (i % 11)
  return {
    id: `u-${String(i + 1).padStart(3, '0')}`,
    name,
    email: `user${i + 1}@example.test`,
    status: i % 5 === 0 ? 'suspended' : 'active',
    createdAt: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T08:00:00+07:00`,
    note: devTable.noteTemplate.replace('{n}', String(i + 1)),
  }
})

export interface DemoQuery {
  q: string
  status: string | null
  from: string | null
  to: string | null
  sort: Sort | null
  page: number
  pageSize: number
  /** `error`: server lỗi; `empty`: kho rỗng. */
  mode: 'ok' | 'error' | 'empty'
  delayMs?: number
}

export interface DemoPage {
  rows: DemoRow[]
  total: number
}

/** Lọc q (tên hoặc email, không phân biệt dấu), trạng thái, khoảng ngày (toApiDateRange), sắp xếp rồi cắt trang. */
export async function queryDemo(query: DemoQuery): Promise<DemoPage> {
  await new Promise((resolve) => setTimeout(resolve, query.delayMs ?? 700))
  if (query.mode === 'error') throw new Error('demo server error')
  if (query.mode === 'empty') return { rows: [], total: 0 }
  const needle = normalizeVi(query.q)
  const range = toApiDateRange(query.from, query.to)
  const lo = range.from ? Date.parse(range.from) : -Infinity
  const hi = range.to ? Date.parse(range.to) : Infinity
  let rows = DEMO_ROWS.filter((r) => {
    if (needle && !normalizeVi(`${r.name} ${r.email}`).includes(needle)) return false
    if (query.status && r.status !== query.status) return false
    const at = Date.parse(r.createdAt)
    return at >= lo && at < hi
  })
  if (query.sort) {
    const { field, dir } = query.sort
    const sign = dir === 'asc' ? 1 : -1
    rows = [...rows].sort((a, b) => sign * String(a[field as keyof DemoRow]).localeCompare(String(b[field as keyof DemoRow]), 'vi'))
  }
  const start = (query.page - 1) * query.pageSize
  return { rows: rows.slice(start, start + query.pageSize), total: rows.length }
}
