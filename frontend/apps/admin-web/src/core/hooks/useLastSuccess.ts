import { useState } from 'react'

export interface LastSuccess<T> {
  data: T | undefined
  /** Thời điểm tải xong của `data` (ms); 0 khi chưa có. */
  at: number
}

/**
 * Giữ kết quả tải thành công gần nhất. Dữ liệu tạm (`keepPreviousData`) chỉ có trong lúc đang tải: khi lần tải mới lỗi
 * thì truy vấn không còn dữ liệu, trang dùng kết quả này để giữ phần không bị ảnh hưởng (thẻ tổng hợp, biểu đồ, bảng).
 */
export function useLastSuccess<T>(data: T | undefined, at: number, isPlaceholder: boolean): LastSuccess<T> {
  const [last, setLast] = useState<LastSuccess<T>>({ data: undefined, at: 0 })
  const fresh = data !== undefined && !isPlaceholder
  if (fresh && (data !== last.data || at !== last.at)) setLast({ data, at })
  return fresh ? { data, at } : last
}
