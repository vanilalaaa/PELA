import { WarningCircle } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import type { WritingIssue } from '@pela/domain'
import { focusWritingIssue, issueText } from './writingIssues'

/** Bảng lỗi ở đầu trang theo từng thẻ; bấm một lỗi để cuộn tới đúng ô (UC-19). Cùng số với thanh lưu. */
export function WritingIssuesPanel({ issues }: { issues: readonly WritingIssue[] }) {
  const { t } = useTranslation()
  if (issues.length === 0) return null
  const sorted = [...issues].sort((a, b) => a.itemIndex - b.itemIndex)
  const title = t('writing.issues.title', { count: issues.length })
  return (
    <section aria-label={title} className="mx-7 mt-5 rounded-2xl border-2 border-coral-500 bg-coral-100 p-4">
      <h2 className="flex items-center gap-2 font-display text-heading font-bold text-coral-700">
        <WarningCircle aria-hidden="true" size={22} weight="bold" />
        {title}
      </h2>
      <p className="mt-1 text-caption font-semibold text-coral-700">{t('writing.issues.hint')}</p>
      <ul className="mt-3 flex flex-col gap-1">
        {sorted.map((issue, i) => (
          <li key={`${issue.itemIndex}-${issue.field}-${issue.code}-${i}`}>
            <button type="button" onClick={() => focusWritingIssue(issue)} className="w-full cursor-pointer rounded-lg px-2 py-1 text-left text-body text-coral-700 hover:bg-white/60">
              <span className="font-extrabold">{t('writing.issues.where', { n: issue.itemIndex + 1, field: t(`writing.fields.${issue.field === 'cefrLevel' ? 'level' : issue.field}`) })}</span>
              {': '}
              {issueText(issue, t)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
