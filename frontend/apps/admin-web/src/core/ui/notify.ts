import { toast } from 'sonner'

/** Thời gian hiện toast (ms): lỗi lâu hơn để kịp đọc. */
export const TOAST_DURATION = { success: 4000, error: 6000 } as const

/** Thông báo ngắn sau thao tác (toast). Chữ lấy từ vi.json ở nơi gọi. */
export const notify = {
  success: (message: string) => toast.success(message, { duration: TOAST_DURATION.success }),
  error: (message: string) => toast.error(message, { duration: TOAST_DURATION.error }),
}
