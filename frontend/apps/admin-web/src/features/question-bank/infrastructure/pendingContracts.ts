import type { Schemas } from '@pela/api-contract'
import type { QuestionBankListQueryDto, QuestionBankRowDto } from './writingDtos'

/**
 * Phần TẠM của Question Bank · Listening chưa có trong `docs/api/openapi.yaml` (chỉ server giả nhận):
 * - `POST /admin/imports/{jobId}/reprocess {clipIndex}`: kiểm lại một bài nghe (không có trong thiết kế; openapi chỉ có `itemIndex` cho
 *   Writing). Chế độ API ẩn nút (`clipReprocess`).
 * Khi openapi có: xóa phần tương ứng ở đây.
 */

export type ImportJobDto = Schemas['ImportJob']

/** Dòng bài nghe của danh sách (openapi; `durationSec`, `orderIndex`, `audioStatus` từ PR #48, API-77). */
export type ListeningRowDto = QuestionBankRowDto

export type ListeningListQueryDto = QuestionBankListQueryDto

/** Không có trong thiết kế: chỉ server giả nhận (`clipReprocess`). */
export interface ClipReprocessBodyDto {
  clipIndex: number
}
