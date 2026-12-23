import type { components, operations } from '@pela/api-contract'

/**
 * Kiểu DTO của Tài khoản người học theo openapi (UC-16, PR #45), cộng HAI trường TẠM chưa có (chỉ server giả trả):
 * - `deletionGraceDays` (// PENDING API-73): số ngày lưu trước khi xóa vĩnh viễn, để hộp Xóa nêu đúng số ngày;
 * - `activity[].title` (// PENDING API-76): tên Lesson / bài nghe / đề Writing của một hoạt động.
 * Server thật chưa trả thì giao diện dùng câu không có số ngày và nhãn theo nguồn. Khi openapi có: xóa phần mở rộng ở đây.
 */

type Json<T> = T extends { content: { 'application/json': infer B } } ? B : never

export type AdminUserRowDto = components['schemas']['AdminUserRow']
export type AdminLearnerRowDto = components['schemas']['AdminLearnerRow']
export type AdminUserReportDto = components['schemas']['AdminUserReport']
export type AccountStatusChangeDto = components['schemas']['AccountStatusChange']

type ListBase = Json<operations['listLearners']['responses'][200]>
type DetailBase = Json<operations['getLearner']['responses'][200]>
type ActivityBase = DetailBase['activity'][number]

export type LearnerActivityDto = ActivityBase & { /** PENDING API-76 */ title?: string | null }
export type AdminUserListDto = ListBase & { /** PENDING API-73 */ deletionGraceDays?: number }
export type AdminUserDetailDto = Omit<DetailBase, 'activity'> & { activity: LearnerActivityDto[]; /** PENDING API-73 */ deletionGraceDays?: number }

export type SuspendBodyDto = NonNullable<operations['suspendLearners']['requestBody']>['content']['application/json']
export type SuspendResultDto = Json<operations['suspendLearners']['responses'][200]>
export type UnsuspendBodyDto = NonNullable<operations['unsuspendLearners']['requestBody']>['content']['application/json']
export type UnsuspendResultDto = Json<operations['unsuspendLearners']['responses'][200]>
