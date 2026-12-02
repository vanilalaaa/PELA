import { createContext, useContext } from 'react'
import type { AuthUseCases } from '@/features/auth/application/authUseCases'

/** Use case của toàn app, tiêm từ composition root (app/container.ts); trang chỉ gọi qua hook `useUseCases`. */
export interface UseCases {
  auth: AuthUseCases
  /** Độ lệch giờ server − máy (ms), dùng cho đếm lùi tạm khóa đăng nhập. */
  serverClock: { offsetMs(): number }
}

export const UseCasesContext = createContext<UseCases | null>(null)

export function useUseCases(): UseCases {
  const value = useContext(UseCasesContext)
  if (!value) throw new Error('UseCasesProvider is missing')
  return value
}
