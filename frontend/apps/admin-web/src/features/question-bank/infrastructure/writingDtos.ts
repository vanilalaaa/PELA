import type { components, operations } from '@pela/api-contract'

/**
 * Kiểu DTO của Question Bank · Writing theo openapi (UC-19, PR #45). Phần TẠM duy nhất: tham số `taskType` và `sort` của
 * `GET /admin/question-bank` (// PENDING API-77), chỉ server giả nhận; chế độ API ẩn lọc loại bài và sắp xếp (`listFilters`).
 */

type Json<T> = T extends { content: { 'application/json': infer B } } ? B : never
type Body<T> = T extends { content: { 'application/json': infer B } } ? B : never

export type WritingImportJobDto = components['schemas']['WritingImportJob']
export type WritingItemDto = components['schemas']['WritingImportItem']
export type WritingWarningDto = WritingImportJobDto['warnings'][number]
export type ImportJobSummaryDto = components['schemas']['ImportJobSummary']
export type ImportJobListDto = Json<operations['listImports']['responses'][200]>

export type QuestionBankListDto = Json<operations['listQuestionBank']['responses'][200]>
export type QuestionBankRowDto = QuestionBankListDto['items'][number]
export type QuestionBankListQueryDto = NonNullable<operations['listQuestionBank']['parameters']['query']> & {
  /** PENDING API-77 */
  taskType?: string
  /** PENDING API-77: `field:asc|desc` */
  sort?: string
}

export type QuestionBankItemDetailDto = components['schemas']['QuestionBankItemDetail']
export type AdminWritingPromptDto = components['schemas']['AdminWritingPrompt']
export type CreateWritingPromptBodyDto = Body<operations['createWritingPrompt']['requestBody']>
export type CreateWritingPromptResultDto = Json<operations['createWritingPrompt']['responses'][201]>
export type UpdateQuestionBankItemBodyDto = Body<operations['updateQuestionBankItem']['requestBody']>
export type SaveImportResultDto = Json<operations['saveImport']['responses'][200]>
export type ListeningOptionsDto = Json<operations['getListeningOptions']['responses'][200]>
export type UploadRequestDto = Body<operations['createAdminUpload']['requestBody']>
export type UploadResultDto = Json<operations['createAdminUpload']['responses'][200]>
