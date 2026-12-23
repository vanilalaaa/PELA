import type { components, operations } from '@pela/api-contract'

/**
 * Kiểu DTO của Report và Báo lỗi theo openapi (UC-29, PR #45), cộng MỘT trường TẠM chưa có (chỉ server giả trả):
 * `ReportParty.suspendedUntil` (// PENDING API-74) để dòng bảng ghi "Đang bị đình chỉ đến dd/mm/yyyy". Server thật chưa có thì dòng
 * chỉ ghi "Đang bị đình chỉ", drawer lấy ngày từ `GET /admin/users/{userId}`. Khi openapi có: xóa phần mở rộng ở đây.
 */

type Json<T> = T extends { content: { 'application/json': infer B } } ? B : never

export type ReportPartyDto = components['schemas']['ReportParty'] & { /** PENDING API-74 */ suspendedUntil?: string | null }
export type UserReportDto = Omit<components['schemas']['AdminUserReport'], 'reporter' | 'reported'> & { reporter: ReportPartyDto; reported: ReportPartyDto }
export type UserReportListDto = Omit<Json<operations['listUserReports']['responses'][200]>, 'items'> & { items: UserReportDto[] }
export type BanBodyDto = NonNullable<operations['banReportedUser']['requestBody']>['content']['application/json']
export type BanResultDto = components['schemas']['ReportBanResult']
export type IgnoreBatchBodyDto = NonNullable<operations['ignoreUserReports']['requestBody']>['content']['application/json']
export type IgnoreBatchResultDto = Json<operations['ignoreUserReports']['responses'][200]>

export type AppReportDto = components['schemas']['AdminAppReport']
export type AppReportListDto = Json<operations['listAppReports']['responses'][200]>
export type ResolveBodyDto = NonNullable<operations['resolveAppReport']['requestBody']>['content']['application/json']

/** Phần của `GET /admin/users/{userId}` mà drawer Report cần: trạng thái đình chỉ hiện tại của người bị report. */
export type LearnerDetailDto = Json<operations['getLearner']['responses'][200]>
