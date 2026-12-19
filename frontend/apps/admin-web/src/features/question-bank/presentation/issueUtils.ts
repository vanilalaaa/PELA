import type { TFunction } from 'i18next'
import type { ImportIssue } from '@pela/domain'
import { anchorId, cardId } from './clipDraft'

export function issueMessage(issue: ImportIssue, t: TFunction): string {
  const key = `listening.issues.code.${issue.code}`
  // Có chi tiết (người nói, lựa chọn) thì dùng câu có chi tiết để phân biệt các lỗi cùng loại trong một bài.
  const detailed = issue.speaker || issue.option ? t(`${key}_WITH`, { speaker: issue.speaker, option: issue.option, defaultValue: '' }) : ''
  // Mã lạ (chỉ server biết): dùng câu của server nếu có, không thì câu chung.
  const base = detailed || (issue.message && issue.message !== issue.code && !t(key, { defaultValue: '' }) ? issue.message : t(key, { defaultValue: t('listening.issues.code.default') }))
  return issue.question ? `${t('listening.issues.questionPrefix', { n: issue.question })}${base}` : base
}

/** Đưa tiêu điểm tới ô của lỗi; không có ô thì tới thẻ bài nghe. */
export function focusIssue(issue: ImportIssue) {
  if (issue.clipIndex === null) return
  const target = document.getElementById(anchorId(issue.clipIndex, issue.column ?? '', issue.row)) ?? document.getElementById(cardId(issue.clipIndex))
  if (!target) return
  target.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  target.focus({ preventScroll: true })
}
