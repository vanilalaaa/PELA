import type { components, operations } from '@pela/api-contract'

/**
 * Kiểu DTO của Tài khoản người học theo openapi (UC-16, PR #45; `deletionGraceDays` API-73 và `activity[].title`, `lessonOrder`,
 * `passed`, nguồn `final_test` API-76 từ PR #48). Các trường mới không bắt buộc: vắng thì hộp Xóa dùng câu không có số ngày và
 * hoạt động chỉ ghi nhãn theo nguồn.
 */

type Json<T> = T extends { content: { 'application/json': infer B } } ? B : never

export type AdminUserRowDto = components['schemas']['AdminUserRow']
export type AdminLearnerRowDto = components['schemas']['AdminLearnerRow']
export type AdminUserReportDto = components['schemas']['AdminUserReport']
export type AccountStatusChangeDto = components['schemas']['AccountStatusChange']

type ListBase = Json<operations['listLearners']['responses'][200]>
type DetailBase = Json<operations['getLearner']['responses'][200]>

export type LearnerActivityDto = DetailBase['activity'][number]
export type AdminUserListDto = ListBase
export type AdminUserDetailDto = DetailBase

export type SuspendBodyDto = NonNullable<operations['suspendLearners']['requestBody']>['content']['application/json']
export type SuspendResultDto = Json<operations['suspendLearners']['responses'][200]>
export type UnsuspendBodyDto = NonNullable<operations['unsuspendLearners']['requestBody']>['content']['application/json']
export type UnsuspendResultDto = Json<operations['unsuspendLearners']['responses'][200]>
