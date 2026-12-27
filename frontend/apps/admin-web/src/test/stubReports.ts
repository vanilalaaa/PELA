import type { ReportsUseCases } from '@/features/reports/application/reportsUseCases'

const notStubbed = (name: string) => () => Promise.reject(new Error(`reports.${name} not stubbed`))

/** Use case Report cho test: mọi hàm mặc định từ chối; truyền `overrides` cho hàm cần dùng. */
export function stubReports(overrides: Partial<ReportsUseCases> = {}): ReportsUseCases {
  return {
    bulkIgnoreEnabled: false,
    listUser: notStubbed('listUser'),
    getUser: notStubbed('getUser'),
    ban: notStubbed('ban'),
    ignore: notStubbed('ignore'),
    ignoreMany: notStubbed('ignoreMany'),
    targetAccount: notStubbed('targetAccount'),
    listApp: notStubbed('listApp'),
    getApp: notStubbed('getApp'),
    resolveApp: notStubbed('resolveApp'),
    dismissApp: notStubbed('dismissApp'),
    ...overrides,
  }
}
