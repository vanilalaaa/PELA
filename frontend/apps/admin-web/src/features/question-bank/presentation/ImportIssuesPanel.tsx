import { WarningCircle } from '@phosphor-icons/react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { ImportIssue } from '@pela/domain'
import { focusIssue, issueMessage } from './issueUtils'

function where(issue: ImportIssue, t: TFunction): string {
  const column = issue.column ? t(`listening.columns.${issue.column}`, { defaultValue: issue.column }) : ''
  if (issue.clipIndex === null) return t('listening.issues.atFile')
  if (issue.row !== null) return t('listening.issues.atRow', { row: issue.row, column })
  return t('listening.issues.atClip', { n: issue.clipIndex + 1, column })
}

/** Bảng lỗi ở đầu trang theo số dòng CSV; bấm một lỗi để cuộn tới thẻ và ô tương ứng (UC-19 E3). */
export function ImportIssuesPanel({ issues }: { issues: readonly ImportIssue[] }) {
  const { t } = useTranslation()
  if (issues.length === 0) return null
  const sorted = [...issues].sort((a, b) => (a.row ?? 1e9) - (b.row ?? 1e9) || (a.clipIndex ?? -1) - (b.clipIndex ?? -1))
  return (
    <section aria-label={t('listening.issues.title', { count: issues.length })} className="mx-7 mt-5 rounded-2xl border-2 border-coral-500 bg-coral-100 p-4">
      <h2 className="flex items-center gap-2 font-display text-heading font-bold text-coral-700">
        <WarningCircle aria-hidden="true" size={22} weight="bold" />
        {t('listening.issues.title', { count: issues.length })}
      </h2>
      <p className="mt-1 text-caption font-semibold text-coral-700">{t('listening.issues.hint')}</p>
      <ul className="mt-3 flex max-h-48 flex-col gap-1 overflow-y-auto">
        {sorted.map((issue, i) => (
          <li key={`${issue.clipIndex}-${issue.row}-${issue.column}-${issue.code}-${i}`}>
            <button type="button" onClick={() => focusIssue(issue)} className="w-full cursor-pointer rounded-lg px-2 py-1 text-left text-body text-coral-700 hover:bg-white/60">
              <span className="font-extrabold">{where(issue, t)}</span>
              {': '}
              {issueMessage(issue, t)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
