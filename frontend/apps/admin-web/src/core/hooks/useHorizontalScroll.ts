import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Theo dõi vùng cuộn ngang của bảng: `left` khi đã cuộn khỏi mép trái, `right` khi còn nội dung bên phải.
 * Dùng để chỉ hiện bóng ở mép cột cố định khi bảng thật sự đang cuộn ngang.
 */
export function useHorizontalScroll<E extends HTMLElement>() {
  const ref = useRef<E | null>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 0
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
  }, [])

  const observer = useRef<ResizeObserver | null>(null)
  const setRef = useCallback(
    (el: E | null) => {
      observer.current?.disconnect()
      ref.current = el
      if (el && typeof ResizeObserver !== 'undefined') {
        observer.current = new ResizeObserver(measure)
        observer.current.observe(el)
        const table = el.firstElementChild
        if (table) observer.current.observe(table)
      }
    },
    [measure],
  )
  useEffect(() => () => observer.current?.disconnect(), [])

  return { attach: setRef, onScroll: measure, ...edges }
}
