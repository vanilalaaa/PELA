import { ApiRequestError, type PelaClient } from '@pela/api-contract'
import type { LearnersUseCases } from '@/features/learners/application/learnersUseCases'
import { createReportsUseCases, type ReportsUseCases } from '@/features/reports/application/reportsUseCases'
import { createApiReportsRepository } from '@/features/reports/infrastructure/ApiReportsRepository'
import type { AccountDirectory } from '@/features/reports/infrastructure/mock/accountDirectory'
import type { MockReports } from '@/features/reports/infrastructure/mock/createMockReports'

export interface ReportsWiring {
  /** Client API thật; null khi chạy mock hoàn toàn. */
  client: PelaClient | null
  /** Chỉ có khi build chạy mock (hằng số lúc build, nên bản build thật không chứa mã mock). Nhận danh bạ nối vào mock Tài khoản. */
  loadMock?: (directory?: AccountDirectory) => Promise<MockReports>
  /** Use case Tài khoản người học (mock) để mock Report đọc tên, trạng thái và đình chỉ người bị report. */
  learners?: LearnersUseCases
}

/**
 * Danh bạ của mock Report đọc và ghi qua use case Tài khoản người học: đình chỉ ở Report thì trang Tài khoản thấy ngay.
 * Chỉ dùng khi chạy mock; chế độ API thật không có lớp này.
 */
export function createLearnersDirectory(learners: LearnersUseCases): AccountDirectory {
  const find = async (userId: string) => {
    try {
      return await learners.get(userId)
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 404) return null
      throw e
    }
  }
  return {
    async lookup(userId) {
      const l = await find(userId)
      return l ? { userId, fullName: l.fullName, username: l.username, avatarUrl: l.avatarUrl, status: l.status, suspendedUntil: l.suspendedUntil } : null
    },
    async suspend(userId, spec) {
      const l = await find(userId)
      if (!l) return 'not_found'
      if (l.status === 'suspended') return 'already_suspended'
      if (l.status === 'pending_deletion') return 'pending_deletion'
      await learners.suspend([l], spec)
      return 'ok'
    },
  }
}

/**
 * Nối nguồn dữ liệu Report và Báo lỗi. Không trộn mock với API thật: có client thì mọi thao tác qua `/admin/reports` và
 * `/admin/app-reports` (Bảng 6.13, API-45…49) và **không có bỏ qua hàng loạt** (API-33 chưa có endpoint); không có thì mọi thao tác
 * qua server giả, có bỏ qua hàng loạt.
 */
export async function wireReports({ client, loadMock, learners }: ReportsWiring): Promise<ReportsUseCases> {
  if (client) return createReportsUseCases(createApiReportsRepository(client), { bulkIgnore: false })
  if (!loadMock) throw new Error('Reports mock is not available in this build')
  const directory = learners ? createLearnersDirectory(learners) : undefined
  return createReportsUseCases((await loadMock(directory)).reports, { bulkIgnore: true })
}
