import { createContext, useContext } from 'react'
import type { AuthUseCases } from '@/features/auth/application/authUseCases'
import type { LearnersUseCases } from '@/features/learners/application/learnersUseCases'
import type { ReportsUseCases } from '@/features/reports/application/reportsUseCases'
import type { ListeningCatalogPort, ListeningImportPort } from '@/features/question-bank/application/ports'
import type { WritingCatalogPort, WritingImportPort } from '@/features/question-bank/application/writingPorts'

/**
 * Nhập và quản lý bài nghe. `catalogConnected = false` khi nhập chạy API thật mà danh sách chưa có endpoint: trang danh sách
 * hiện banner dev "Danh sách chưa nối API" và sau khi lưu mở trang tóm tắt thay vì chuyển sang danh sách mock.
 */
export interface ListeningUseCases {
  import: ListeningImportPort
  catalog: ListeningCatalogPort
  catalogConnected: boolean
}

/**
 * Nhập và quản lý đề Writing. Chạy API thật thì mọi thao tác đi qua `/admin/imports` và `/admin/question-bank` (Bảng 6.13);
 * phần không có trong thiết kế (nhập thủ công API-37, topic API-30, dải job API-31) khai ở `catalog.capabilities` để giao diện ẩn.
 */
export interface WritingUseCases {
  import: WritingImportPort
  catalog: WritingCatalogPort
}

/** Use case của toàn app, tiêm từ composition root (app/container.ts); trang chỉ gọi qua hook `useUseCases`. */
export interface UseCases {
  auth: AuthUseCases
  listening: ListeningUseCases
  /** Tài khoản người học (UC-16). */
  learners: LearnersUseCases
  /** Report người dùng và Báo lỗi ứng dụng (UC-29). */
  reports: ReportsUseCases
  writing: WritingUseCases
  /** Độ lệch giờ server − máy (ms), dùng cho đếm lùi tạm khóa đăng nhập. */
  serverClock: { offsetMs(): number }
}

export const UseCasesContext = createContext<UseCases | null>(null)

export function useUseCases(): UseCases {
  const value = useContext(UseCasesContext)
  if (!value) throw new Error('UseCasesProvider is missing')
  return value
}
