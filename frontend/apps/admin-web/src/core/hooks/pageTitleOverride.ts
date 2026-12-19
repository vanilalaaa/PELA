import { useEffect } from 'react'
import { create } from 'zustand'

/**
 * Tiêu đề trang động (vd. "Xem đề" hay "Sửa đề" tùy trạng thái đề) cho Topbar và document.title. Mặc định AdminLayout lấy tiêu đề từ
 * `handle.titleKey` của route; trang nào chỉ biết tiêu đề sau khi tải dữ liệu thì gọi `usePageTitleOverride`.
 */
export const usePageTitleStore = create<{ title: string | null; set: (title: string | null) => void }>((set) => ({ title: null, set: (title) => set({ title }) }))

/** Đặt tiêu đề trang cho tới khi trang rời đi (`null` = dùng tiêu đề của route). */
export function usePageTitleOverride(title: string | null) {
  const set = usePageTitleStore((s) => s.set)
  useEffect(() => {
    set(title)
    return () => set(null)
  }, [title, set])
}
