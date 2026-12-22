import type { Schemas } from '@pela/api-contract'
import type { QuestionBankListQueryDto, QuestionBankRowDto } from './writingDtos'

/**
 * Phần TẠM của Question Bank · Listening chưa có trong `docs/api/openapi.yaml` (chỉ server giả trả hoặc nhận):
 * - dòng `GET /admin/question-bank?skill=listening` thêm `durationSec`, `orderIndex`, `audioStatus`; tham số `sort` (// PENDING API-77).
 *   Chế độ API ẩn thời lượng, trạng thái audio, sắp xếp và đổi thứ tự (`catalog.capabilities.listExtras`, `reorder`);
 * - `POST /admin/imports/{jobId}/reprocess {clipIndex}`: kiểm lại một bài nghe (không có trong thiết kế; openapi chỉ có `itemIndex` cho
 *   Writing). Chế độ API ẩn nút (`clipReprocess`).
 * Khi openapi có: xóa phần tương ứng ở đây.
 */

export type ImportJobDto = Schemas['ImportJob']

export type ListeningRowDto = QuestionBankRowDto & {
  /** PENDING API-77 */
  durationSec?: number | null
  /** PENDING API-77 */
  orderIndex?: number | null
  /** PENDING API-77 */
  audioStatus?: 'ready' | 'missing'
}

export type ListeningListQueryDto = QuestionBankListQueryDto

/** Không có trong thiết kế: chỉ server giả nhận (`clipReprocess`). */
export interface ClipReprocessBodyDto {
  clipIndex: number
}
