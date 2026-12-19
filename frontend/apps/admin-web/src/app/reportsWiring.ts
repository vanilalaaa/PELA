import type { PelaClient } from '@pela/api-contract'
import type { MockAccounts } from '@/features/learners/infrastructure/mock/mockLearnersServer'
import { createReportsUseCases, type ReportsUseCases } from '@/features/reports/application/reportsUseCases'
import { createApiReportsRepository } from '@/features/reports/infrastructure/ApiReportsRepository'
import type { AccountDirectory } from '@/features/reports/infrastructure/mock/accountDirectory'
import type { MockReports } from '@/features/reports/infrastructure/mock/createMockReports'

export interface ReportsWiring {
  /** Client API thật; null khi chạy mock hoàn toàn. */
  client: PelaClient | null
  /** Chỉ có khi build chạy mock (hằng số lúc build, nên bản build thật không chứa mã mock). Nhận danh bạ nối vào mock Tài khoản. */
  loadMock?: (directory?: AccountDirectory) => Promise<MockReports>
  /** Cầu nối tới kho mock Tài khoản người học để mock Report đọc tên, trạng thái và đình chỉ người bị report. */
  accounts?: MockAccounts
}

/**
 * Danh bạ của mock Report đọc và ghi cùng kho với mock Tài khoản người học qua cầu nối trong tiến trình (như backend thật: một lượt
 * đọc/ghi cơ sở dữ liệu chung, không gọi lại API): đình chỉ ở Report thì trang Tài khoản thấy ngay. Chỉ dùng khi chạy mock.
 */
export function createLearnersDirectory(accounts: MockAccounts): AccountDirectory {
  return {
    lookup: async (userId) => accounts.find(userId),
    suspend: async (userId, spec) => accounts.suspend(userId, spec),
  }
}

/**
 * Nối nguồn dữ liệu Report và Báo lỗi. Không trộn mock với API thật: có client thì mọi thao tác qua `/admin/reports` và
 * `/admin/app-reports` (Bảng 6.13, API-45…49) và **không có bỏ qua hàng loạt** (API-33 chưa có endpoint); không có thì mọi thao tác
 * qua server giả, có bỏ qua hàng loạt.
 */
export async function wireReports({ client, loadMock, accounts }: ReportsWiring): Promise<ReportsUseCases> {
  if (client) return createReportsUseCases(createApiReportsRepository(client), { bulkIgnore: false })
  if (!loadMock) throw new Error('Reports mock is not available in this build')
  const directory = accounts ? createLearnersDirectory(accounts) : undefined
  return createReportsUseCases((await loadMock(directory)).reports, { bulkIgnore: true })
}
