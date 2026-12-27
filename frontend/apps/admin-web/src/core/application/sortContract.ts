export type SortDir = 'asc' | 'desc'

/** Tên trường của một tham số `sort` dạng `field:asc|desc` trong openapi (vd. `'createdAt:asc' | 'createdAt:desc'` → `'createdAt'`). */
export type SortFieldOf<P> = P extends `${infer F}:${SortDir}` ? F : never

/** Trường sắp xếp của query một operation openapi; operation không có tham số `sort` thì `never` (không trường nào). */
export type QuerySortField<Q> = Q extends { sort?: infer S } ? SortFieldOf<NonNullable<S>> : never

/**
 * Danh sách trường sắp xếp lấy từ một kiểu hợp đồng: khai bằng `Record<F, true>` nên thiếu hay thừa trường so với kiểu là lỗi
 * biên dịch (không viết danh sách tay rồi để lệch openapi).
 */
export function sortFields<F extends string>(fields: Record<F, true>): readonly F[] {
  return Object.keys(fields) as F[]
}

/**
 * Chỉ giữ sắp xếp server nhận: trường ngoài `allowed` (vd. link cũ `?sort=lessonsCompleted:desc`) thì bỏ, repository không gửi
 * `sort` và server dùng thứ tự mặc định của nó.
 */
export function sanitizeSort<F extends string>(
  sort: { field: string; dir: SortDir } | null,
  allowed: readonly F[],
): { field: F; dir: SortDir } | null {
  if (!sort || (sort.dir !== 'asc' && sort.dir !== 'desc')) return null
  return (allowed as readonly string[]).includes(sort.field) ? { field: sort.field as F, dir: sort.dir } : null
}

/**
 * Tham số `sort` gửi server, đúng kiểu enum `field:asc|desc` của openapi: chỉ trả khi trường nằm trong `allowed` (kiểm, không ép
 * kiểu); ngoài danh sách hoặc không sắp xếp thì `undefined` (server dùng thứ tự mặc định).
 */
export function toSortParam<F extends string>(sort: { field: string; dir: SortDir } | null, allowed: readonly F[]): `${F}:${SortDir}` | undefined {
  const s = sanitizeSort(sort, allowed)
  return s ? `${s.field}:${s.dir}` : undefined
}
