import { useSyncExternalStore } from 'react'

/** Theo dõi một media query (ví dụ bố cục gọn ở màn 1366×768, UI-4). Không có `matchMedia` thì coi là không khớp. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {}
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  )
}

/** Độ rộng ≤ 1366px: các trang có nhiều thẻ phía trên bảng dùng bố cục gọn. */
export const COMPACT_QUERY = '(max-width: 1366px)'
