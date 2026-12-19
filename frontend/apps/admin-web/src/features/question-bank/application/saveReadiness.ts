import type { ImportIssue } from '@pela/domain'
import type { ImportJob } from './types'

export type SaveBlock =
  | { kind: 'readOnly' }
  | { kind: 'issues'; count: number }
  | { kind: 'audio'; count: number }
  | { kind: 'generating'; count: number }

/**
 * "Lưu vào kho" chỉ bật khi job còn sửa được, mọi bài hết lỗi và có audio khớp bản mới nhất (BR-37). Trả lý do khi tắt:
 * ưu tiên lỗi cần sửa, rồi bài đang tạo audio, rồi bài chưa có audio / cần tạo lại.
 */
export function saveBlock(job: ImportJob, issues: readonly ImportIssue[]): SaveBlock | null {
  if (job.status !== 'preview_ready') return { kind: 'readOnly' }
  if (issues.length > 0) return { kind: 'issues', count: issues.length }
  const generating = job.clips.filter((c) => c.audio.state === 'generating').length
  if (generating > 0) return { kind: 'generating', count: generating }
  const missing = job.clips.filter((c) => c.audio.state !== 'ready').length
  if (missing > 0) return { kind: 'audio', count: missing }
  return null
}

/** Số bài còn lỗi (khác nhau theo clipIndex), dùng cho "Còn {n} lỗi". */
export const errorClipCount = (issues: readonly ImportIssue[]) => new Set(issues.map((i) => i.clipIndex ?? -1)).size
