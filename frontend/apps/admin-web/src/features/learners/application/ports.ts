import type { BulkResult, DeleteResult, LearnerDetail, LearnerListQuery, LearnerPage, SuspendSpec } from './types'

/**
 * Tài khoản người học (UC-16): `/admin/users` theo openapi (PR #45). Lỗi là `ApiRequestError`: đọc 404 `USER_NOT_FOUND` cho cả
 * id không tồn tại lẫn id của Admin; thao tác trên id của Admin (một id) bị 403 `TARGET_IS_ADMIN` (UC-16 E1).
 */
export interface LearnersPort {
  list(query: LearnerListQuery): Promise<LearnerPage>
  get(userId: string): Promise<LearnerDetail>
  suspend(userIds: string[], spec: SuspendSpec): Promise<BulkResult>
  unsuspend(userIds: string[]): Promise<BulkResult>
  remove(userId: string): Promise<DeleteResult>
}
