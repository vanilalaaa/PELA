import type { components, operations } from '@pela/api-contract'

/**
 * Kiểu DTO của Report và Báo lỗi theo openapi (UC-29, PR #45; `ReportParty.suspendedUntil` API-74 từ PR #48). Trường đó không bắt
 * buộc: vắng thì dòng bảng chỉ ghi "Đang bị đình chỉ" và drawer lấy ngày từ `GET /admin/users/{userId}`.
 */

type Json<T> = T extends { content: { 'application/json': infer B } } ? B : never

export type ReportPartyDto = components['schemas']['ReportParty']
export type UserReportDto = components['schemas']['AdminUserReport']
export type UserReportListDto = Json<operations['listUserReports']['responses'][200]>
export type BanBodyDto = NonNullable<operations['banReportedUser']['requestBody']>['content']['application/json']
export type BanResultDto = components['schemas']['ReportBanResult']
export type IgnoreBatchBodyDto = NonNullable<operations['ignoreUserReports']['requestBody']>['content']['application/json']
export type IgnoreBatchResultDto = Json<operations['ignoreUserReports']['responses'][200]>

export type AppReportDto = components['schemas']['AdminAppReport']
export type AppReportListDto = Json<operations['listAppReports']['responses'][200]>
export type ResolveBodyDto = NonNullable<operations['resolveAppReport']['requestBody']>['content']['application/json']

/** Phần của `GET /admin/users/{userId}` mà drawer Report cần: trạng thái đình chỉ hiện tại của người bị report. */
export type LearnerDetailDto = Json<operations['getLearner']['responses'][200]>
