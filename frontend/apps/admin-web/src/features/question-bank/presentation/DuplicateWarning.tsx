import { Warning } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { WritingDuplicate } from '../application/writingTypes'

/**
 * Cảnh báo đề gần trùng với đề có sẵn (Admin.QuestionBank.Duplicates). Server tính danh sách; client chỉ hiện đề giống nhất
 * kèm "và {n} đề khác", không có ngưỡng và không chặn lưu.
 */
export function DuplicateWarning({ duplicates }: { duplicates: readonly WritingDuplicate[] }) {
  const { t } = useTranslation()
  if (duplicates.length === 0) return null
  const best = duplicates.reduce((a, b) => (b.similarity > a.similarity ? b : a))
  const others = duplicates.length - 1
  return (
    <div role="note" className="flex items-start gap-2.5 rounded-xl border-2 border-amber-500 bg-amber-500/10 px-3.5 py-3 font-bold text-amber-700">
      <Warning aria-hidden="true" size={20} weight="bold" className="mt-px shrink-0" />
      <p>
        {t('writing.duplicates.similar', { percent: Math.round(best.similarity * 100) })}{' '}
        <Link className="underline" to={`/question-bank/writing/${best.itemId}`} target="_blank" rel="noopener noreferrer">
          {t('writing.duplicates.open')}
        </Link>
        {others > 0 ? ` ${t('writing.duplicates.others', { count: others })}` : ''}
      </p>
    </div>
  )
}
