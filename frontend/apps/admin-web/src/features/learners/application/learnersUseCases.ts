import { sanitizeSort } from '@/core/application/sortContract'
import { canDelete, canSuspend, canUnsuspend, partition } from './learnerActions'
import type { LearnersPort } from './ports'
import { LEARNER_SORT_FIELDS, type DeleteResult, type Learner, type LearnerDetail, type LearnerListQuery, type LearnerPage, type SkipReason, type SuspendSpec } from './types'

/** Số tài khoản bị bỏ qua theo từng lý do, theo thứ tự xuất hiện đầu tiên. */
export interface SkipCount {
  reason: SkipReason
  count: number
}

/**
 * Kết quả thao tác hàng loạt (openapi `{succeeded, skipped[{userId, reason}]}`): `skipped` gộp cả dòng bị lọc ở client
 * (trạng thái không hợp lệ) lẫn dòng server bỏ qua, đếm theo lý do để toast nói rõ vì sao.
 */
export interface BulkOutcome {
  done: number
  skipped: SkipCount[]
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

/** Tổng số tài khoản bị bỏ qua. */
export const skippedTotal = (skipped: readonly SkipCount[]): number => skipped.reduce((n, s) => n + s.count, 0)

export function countSkips(reasons: readonly SkipReason[]): SkipCount[] {
  const out: SkipCount[] = []
  for (const reason of reasons) {
    const hit = out.find((s) => s.reason === reason)
    if (hit) hit.count += 1
    else out.push({ reason, count: 1 })
  }
  return out
}

/** Lý do của dòng bị lọc ở client khi đình chỉ (chỉ đình chỉ tài khoản đang hoạt động). */
const suspendSkipReason = (l: Learner): SkipReason => (l.status === 'pending_deletion' ? 'pending_deletion' : 'already_suspended')

export function createLearnersUseCases(port: LearnersPort): LearnersUseCases {
  return {
    // Sắp xếp ngoài hợp đồng (link cũ) bỏ ở đây, không gửi lên server (sẽ bị 422).
    list: (query) => port.list({ ...query, sort: sanitizeSort(query.sort, LEARNER_SORT_FIELDS) }),
    get: (userId) => port.get(userId),
    async suspend(targets, spec) {
      const { eligible, skipped } = partition(targets, canSuspend)
      const local = skipped.map(suspendSkipReason)
      if (eligible.length === 0) return { done: 0, skipped: countSkips(local), suspendedUntil: null }
      const out = await port.suspend(eligible.map((l) => l.userId), spec)
      return { done: out.succeeded, skipped: countSkips([...local, ...out.skipped.map((s) => s.reason)]), suspendedUntil: out.suspendedUntil }
    },
    async unsuspend(targets) {
      const { eligible, skipped } = partition(targets, canUnsuspend)
      const local = skipped.map((): SkipReason => 'not_suspended')
      if (eligible.length === 0) return { done: 0, skipped: countSkips(local) }
      const out = await port.unsuspend(eligible.map((l) => l.userId))
      return { done: out.succeeded, skipped: countSkips([...local, ...out.skipped.map((s) => s.reason)]) }
    },
    async remove(target) {
      if (!canDelete(target)) throw new Error('Learner cannot be deleted in its current status')
      return port.remove(target.userId)
    },
  }
}
