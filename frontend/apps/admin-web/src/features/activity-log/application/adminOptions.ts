import { normalizeVi } from '@/core/format'
import type { AdminOption } from './types'

/** Lọc Admin theo tên hoặc email, không phân biệt dấu và hoa thường, đ = d (ADMIN-FLOW-23, UC-30 bước 2). Rỗng → tất cả. */
export function filterAdminOptions(options: readonly AdminOption[], query: string): AdminOption[] {
  const needle = normalizeVi(query.trim())
  if (needle === '') return [...options]
  return options.filter((o) => normalizeVi(`${o.fullName} ${o.email ?? ''}`).includes(needle))
}
