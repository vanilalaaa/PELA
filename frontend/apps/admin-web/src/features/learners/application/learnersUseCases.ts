import { canDelete, canSuspend, canUnsuspend, partition } from './learnerActions'
import type { LearnersPort } from './ports'
import type { DeleteResult, Learner, LearnerDetail, LearnerListQuery, LearnerPage, SuspendSpec } from './types'

/** Kết quả thao tác hàng loạt: `skipped` gồm cả dòng không hợp lệ bị lọc trước lẫn dòng server bỏ qua (số gửi − số xử lý). */
export interface BulkOutcome {
  done: number
  skipped: number
}

export interface LearnersUseCases {
  list(query: LearnerListQuery): Promise<LearnerPage>
  get(userId: string): Promise<LearnerDetail>
  /** Chỉ gửi các tài khoản đang hoạt động; không có tài khoản hợp lệ thì không gọi server. */
  suspend(targets: readonly Learner[], spec: SuspendSpec): Promise<BulkOutcome & { suspendedUntil: string | null }>
  /** Chỉ gửi các tài khoản đang bị đình chỉ. */
  unsuspend(targets: readonly Learner[]): Promise<BulkOutcome>
  /** Xóa từng tài khoản (BR-33); tài khoản Chờ xóa bị từ chối ngay ở client. */
  remove(target: Learner): Promise<DeleteResult>
}

export function createLearnersUseCases(port: LearnersPort): LearnersUseCases {
  return {
    list: (query) => port.list(query),
    get: (userId) => port.get(userId),
    async suspend(targets, spec) {
      const { eligible } = partition(targets, canSuspend)
      if (eligible.length === 0) return { done: 0, skipped: targets.length, suspendedUntil: null }
      const out = await port.suspend(eligible.map((l) => l.userId), spec)
      return { done: out.suspended, skipped: targets.length - out.suspended, suspendedUntil: out.suspendedUntil }
    },
    async unsuspend(targets) {
      const { eligible } = partition(targets, canUnsuspend)
      if (eligible.length === 0) return { done: 0, skipped: targets.length }
      const out = await port.unsuspend(eligible.map((l) => l.userId))
      return { done: out.unsuspended, skipped: targets.length - out.unsuspended }
    },
    async remove(target) {
      if (!canDelete(target)) throw new Error('Learner cannot be deleted in its current status')
      return port.remove(target.userId)
    },
  }
}
