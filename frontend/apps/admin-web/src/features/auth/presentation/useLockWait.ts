import { useEffect, useState } from 'react'
import { lockWait, type LockWait } from '../application/lockCountdown'

/**
 * Đếm lùi tạm khóa đăng nhập mỗi giây theo giờ server (UC-15 E3). `until` null (không có mốc) → không đếm.
 * Trả `wait` (còn lại bao nhiêu) và `expired` (đã hết giờ, bật lại nút).
 */
export function useLockWait(until: string | null, offsetMs: () => number): { wait: LockWait | null; expired: boolean } {
  const [state, setState] = useState<{ until: string | null; wait: LockWait | null }>({ until: null, wait: null })
  useEffect(() => {
    if (!until) return undefined
    const tick = () => setState({ until, wait: lockWait(until, offsetMs(), Date.now()) })
    const first = window.setTimeout(tick, 0)
    const id = window.setInterval(tick, 1000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [until, offsetMs])
  const measured = state.until === until
  return { wait: measured ? state.wait : null, expired: !!until && measured && state.wait === null }
}
