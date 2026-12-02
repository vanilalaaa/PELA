import type { TFunction } from 'i18next'
import { WRITING_WORD_LIMITS, type WritingField, type WritingIssue } from '@pela/domain'

/** Lỗi đầu tiên của một trường trong danh sách lỗi của thẻ. */
export const issueOf = (issues: readonly WritingIssue[], field: WritingField): WritingIssue | undefined => issues.find((i) => i.field === field)

/** Chữ hiển thị cho một lỗi theo mã (vi.json `writing.issues.*`); mã lạ của server dùng câu của server nếu có. */
export function issueText(issue: WritingIssue, t: TFunction): string {
  const key = `writing.issues.${issue.code}`
  return t(key, { defaultValue: issue.message && issue.message !== issue.code ? issue.message : t('writing.issues.unknown'), min: WRITING_WORD_LIMITS.min, max: WRITING_WORD_LIMITS.max })
}

/** Id ô của một trường, để bảng lỗi và nút lỗi đưa focus tới đúng ô (lỗi khoảng số từ gắn vào ô số từ tối đa). */
export const writingFieldId = (idPrefix: string, field: WritingField) => `${idPrefix}-${field === 'wordRange' ? 'maxWords' : field}`

/** Id thẻ đề và tiền tố id các ô trong thẻ (bảng lỗi cuộn tới đúng thẻ và ô). */
export const writingCardId = (index: number) => `writing-card-${index}`
export const writingCardPrefix = (index: number) => `w${index}`

/** Đưa tiêu điểm tới ô của lỗi; không có ô thì tới thẻ đề. */
export function focusWritingIssue(issue: WritingIssue) {
  const target = document.getElementById(writingFieldId(writingCardPrefix(issue.itemIndex), issue.field)) ?? document.getElementById(writingCardId(issue.itemIndex))
  if (!target) return
  target.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  target.focus({ preventScroll: true })
}
