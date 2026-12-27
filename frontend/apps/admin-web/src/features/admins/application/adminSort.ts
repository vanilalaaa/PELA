import type { Sort } from '@/core/hooks/useTableUrlState'
import type { AdminAccount } from './types'

/** Danh bạ không phân trang và server không sắp xếp (openapi `listAdmins` chỉ có `q`), nên sắp xếp ở client theo họ tên hoặc ngày tham gia. */
export function sortAdmins(items: readonly AdminAccount[], sort: Sort | null): AdminAccount[] {
  const sign = sort?.dir === 'desc' ? -1 : 1
  const by = sort?.field ?? 'joinedAt'
  return [...items].sort((a, b) => {
    const diff = by === 'fullName' ? a.fullName.localeCompare(b.fullName, 'vi') : Date.parse(a.joinedAt) - Date.parse(b.joinedAt)
    return sign * (diff || a.fullName.localeCompare(b.fullName, 'vi'))
  })
}

/** Cột "Tài khoản": username nếu có, không thì email (GAP-116). */
export const loginAccountOf = (a: Pick<AdminAccount, 'username' | 'email'>): string => a.username?.trim() || a.email || ''
