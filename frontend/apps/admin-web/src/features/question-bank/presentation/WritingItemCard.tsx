import { ArrowsClockwise, Trash } from '@phosphor-icons/react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import type { WritingIssue } from '@pela/domain'
import { Badge } from '@/core/ui/badge'
import { Button } from '@/core/ui/button'
import { cn } from '@/core/ui/lib/cn'
import type { WritingItemDraft } from '../application/writingTypes'
import { InlineAlert } from '@/core/ui/inline-alert'
import { DuplicateWarning } from './DuplicateWarning'
import { WritingFields } from './WritingFields'
import { writingCardId, writingCardPrefix } from './writingIssues'

export interface WritingItemCardProps {
  index: number
  draft: WritingItemDraft
  issues: readonly WritingIssue[]
  topics: readonly string[]
  /** Khóa mọi ô và nút của thẻ (đang xử lý lại). */
  locked: boolean
  reprocessing: boolean
  /** Thẻ giống một thẻ khác trong cùng tệp (cảnh báo của server, không chặn lưu). */
  inFileDuplicate: boolean
  /** Các hàm nhận `index` để cha truyền hàm ổn định (thẻ không dựng lại khi thẻ khác đổi). */
  onChange: (index: number, next: WritingItemDraft) => void
  onDelete: (index: number) => void
  onReprocess: (index: number) => void
}

const sameIssues = (a: readonly WritingIssue[], b: readonly WritingIssue[]) => a.length === b.length && a.every((x, i) => x.field === b[i]!.field && x.code === b[i]!.code && x.message === b[i]!.message)

/** Thẻ một đề ở bản xem trước: sửa tại chỗ, tag "AI đề xuất" khi ghi chú chấm do AI, cảnh báo đề trùng, Xử lý lại, Xóa thẻ (UC-19). */
function WritingItemCardView(p: WritingItemCardProps) {
  const { t } = useTranslation()
  const { index, draft } = p
  return (
    <article id={writingCardId(index)} tabIndex={-1} aria-busy={p.reprocessing} className={cn('mx-7 mt-5 rounded-2xl border bg-white p-5 outline-none', p.issues.length > 0 ? 'border-coral-500' : 'border-gray-200')}>
      <header className="flex items-center gap-3">
        <h2 className="font-display text-heading font-bold text-gray-900">{t('writing.card.heading', { n: index + 1 })}</h2>
        {draft.edited ? <Badge tone="neutral">{t('writing.card.edited')}</Badge> : null}
        <div className="ml-auto flex items-center gap-2">
          <Button variant="secondary" size="sm" aria-label={t('writing.card.reprocessAria', { n: index + 1 })} disabled={p.locked} onClick={() => p.onReprocess(index)}>
            <ArrowsClockwise aria-hidden="true" size={16} weight="bold" />
            {p.reprocessing ? t('writing.card.reprocessing') : t('writing.card.reprocess')}
          </Button>
          <Button variant="destructive-soft" size="sm" aria-label={t('writing.card.deleteAria', { n: index + 1 })} disabled={p.locked} onClick={() => p.onDelete(index)}>
            <Trash aria-hidden="true" size={16} weight="bold" />
            {t('writing.card.delete')}
          </Button>
        </div>
      </header>
      <div className="mt-4">
        <WritingFields
          idPrefix={writingCardPrefix(index)}
          value={draft}
          issues={p.issues}
          topics={p.topics}
          disabled={p.locked}
          noteTag={draft.noteSource === 'ai'}
          onChange={(patch) => p.onChange(index, { ...draft, ...patch, edited: true, ...(patch.text !== undefined ? { duplicates: [] } : {}) })}
        >
          <DuplicateWarning duplicates={draft.text.trim() === '' ? [] : draft.duplicates} />
          {p.inFileDuplicate ? <InlineAlert tone="info">{t('writing.warnings.DUPLICATE_IN_FILE')}</InlineAlert> : null}
        </WritingFields>
      </div>
    </article>
  )
}

/** Gõ ở một thẻ chỉ dựng lại thẻ đó (danh sách có thể tới hàng chục thẻ). */
export const WritingItemCard = memo(
  WritingItemCardView,
  (a, b) =>
    a.index === b.index &&
    a.draft === b.draft &&
    a.topics === b.topics &&
    a.locked === b.locked &&
    a.reprocessing === b.reprocessing &&
    a.inFileDuplicate === b.inFileDuplicate &&
    a.onChange === b.onChange &&
    a.onDelete === b.onDelete &&
    a.onReprocess === b.onReprocess &&
    sameIssues(a.issues, b.issues),
)
