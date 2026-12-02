import { toast } from 'sonner'

/** Thông báo ngắn sau thao tác (toast). Chữ lấy từ vi.json ở nơi gọi. */
export const notify = {
  success: (message: string) => toast.success(message),
  error: (message: string) => toast.error(message),
}
