import type { DeleteResult, LearnerDetail, LearnerListQuery, LearnerPage, SuspendResult, SuspendSpec, UnsuspendResult } from './types'

/**
 * Tài khoản người học (UC-16): `/admin/users` theo Bảng 6.13 (chưa có trong openapi, xem docs/api-requests.md API-41…44).
 * Lỗi là `ApiRequestError`: 404 `USER_NOT_FOUND` cho cả id không tồn tại lẫn id của Admin (UC-16 E1, không lộ là Admin).
 */
export interface LearnersPort {
  list(query: LearnerListQuery): Promise<LearnerPage>
  get(userId: string): Promise<LearnerDetail>
  suspend(userIds: string[], spec: SuspendSpec): Promise<SuspendResult>
  unsuspend(userIds: string[]): Promise<UnsuspendResult>
  remove(userId: string): Promise<DeleteResult>
}
