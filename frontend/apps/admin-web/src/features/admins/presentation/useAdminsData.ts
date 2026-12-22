import { useQuery } from '@tanstack/react-query'
import { useUseCases } from '@/app/useCases'

export const adminsKeys = {
  list: (q: string) => ['admins', 'list', q] as const,
  detail: (id: string) => ['admins', 'detail', id] as const,
}

/** Danh bạ Admin (không phân trang); lỗi của truy vấn hiện tại thì báo lỗi. */
export function useAdminList(q: string) {
  const { admins } = useUseCases()
  return useQuery({ queryKey: adminsKeys.list(q), queryFn: () => admins.list({ q }), retry: false })
}

/** Hồ sơ chỉ xem của một Admin kèm thao tác gần nhất; chỉ tải khi có id. 404 không thử lại. */
export function useAdminDetail(adminId: string | null) {
  const { admins } = useUseCases()
  return useQuery({ queryKey: adminsKeys.detail(adminId ?? ''), queryFn: () => admins.detail(adminId!), enabled: adminId !== null, retry: false })
}
