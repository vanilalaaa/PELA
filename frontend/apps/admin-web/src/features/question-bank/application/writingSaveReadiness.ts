import type { WritingIssue } from '@pela/domain'
import type { WritingJob } from './writingTypes'

export type WritingSaveBlock = { kind: 'readOnly' } | { kind: 'noItems' } | { kind: 'issues'; count: number }

/**
 * "Lưu vào kho" chỉ bật khi job còn sửa được, còn ít nhất một thẻ và mọi thẻ hết lỗi (UC-19, BR-34). Trả lý do khi tắt:
 * không sửa được → chỉ xem; không còn thẻ; còn lỗi. Lỗi AI (embedding) chỉ xảy ra khi lưu nên không chặn nút.
 */
export function writingSaveBlock(status: WritingJob['status'], itemCount: number, issues: readonly WritingIssue[]): WritingSaveBlock | null {
  if (status !== 'preview_ready') return { kind: 'readOnly' }
  if (itemCount === 0) return { kind: 'noItems' }
  if (issues.length > 0) return { kind: 'issues', count: issues.length }
  return null
}

/** Số thẻ có lỗi (khác nhau theo itemIndex). */
export const errorItemCount = (issues: readonly WritingIssue[]) => new Set(issues.map((i) => i.itemIndex)).size
