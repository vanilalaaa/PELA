import { ArrowLeft } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { useUseCases } from '@/app/useCases'
import { formatDate } from '@/core/format'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { usePageTitleOverride } from '@/core/hooks/pageTitleOverride'
import { Button } from '@/core/ui/button'
import { ErrorState } from '@/core/ui/error-state'
import { InlineAlert } from '@/core/ui/inline-alert'
import { notify } from '@/core/ui/notify'
import { PageHeader } from '@/core/ui/page-header'
import { Skeleton } from '@/core/ui/skeleton'
import { mapImportError, needsReload, type ImportFailure } from '../application/importErrors'
import type { SavedWritingItem, WritingItemInput, WritingOptions } from '../application/writingTypes'
import { useInvalidateWriting, useWritingOptions, writingKeys } from './useWritingData'
import { WritingItemForm } from './WritingItemForm'
import { WritingNotConnected } from './WritingNotConnected'
import { WritingRetireDialog } from './WritingRetireDialog'
import { WritingStatusBadge } from './WritingStatusBadge'
import { writingFailureText } from './writingErrorText'

/** Dấu phân cách dòng phụ: phần tử riêng, bỏ qua với trình đọc màn hình; khoảng cách do `gap` của cha quyết định. */
const Dot = () => <span aria-hidden="true">·</span>

const toInput = (item: SavedWritingItem): WritingItemInput => ({
  text: item.text,
  scoringNote: item.scoringNote,
  topic: item.topic,
  cefrLevel: item.cefrLevel,
  questionType: item.questionType,
  minWords: item.minWords,
  maxWords: item.maxWords,
})

/** Sửa đề Writing đã lưu: `/question-bank/writing/:itemId` (UC-19 A1). Đề đã ngừng sử dụng chỉ xem. */
export function WritingItemEditPage() {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const { itemId = '' } = useParams()
  const options = useWritingOptions()
  const [version, setVersion] = useState(0)
  const item = useQuery({ queryKey: writingKeys.item(itemId), queryFn: () => writing.import.getItem(itemId), enabled: writing.connected, retry: false })
  useDocumentTitle(t('writing.edit.title'))

  if (!writing.connected) {
    return (
      <>
        <PageHeader title={t('writing.edit.title')} />
        <WritingNotConnected />
      </>
    )
  }
  if (item.isError) {
    return (
      <>
        <PageHeader title={t('writing.edit.title')} />
        <div className="px-7 py-6">
          <ErrorState title={t('writing.edit.loadFailed')} description={writingFailureText(mapImportError(item.error), t)} onRetry={() => void item.refetch()} retrying={item.isFetching} />
        </div>
      </>
    )
  }
  if (!item.data) {
    return (
      <>
        <PageHeader title={t('writing.edit.title')} />
        <div className="flex flex-col gap-3 px-7 py-6" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </>
    )
  }
  return <EditView key={`${item.data.itemId}-${version}`} item={item.data} options={options} onSaved={() => setVersion((v) => v + 1)} />
}

function EditView({ item, options, onSaved }: { item: SavedWritingItem; options: WritingOptions; onSaved: () => void }) {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const qc = useQueryClient()
  const invalidate = useInvalidateWriting()
  const retired = item.status === 'retired'
  const initial = useMemo(() => toInput(item), [item])
  const [failure, setFailure] = useState<ImportFailure | null>(null)
  const [retireOpen, setRetireOpen] = useState(false)
  usePageTitleOverride(retired ? t('writing.edit.view') : t('writing.edit.title'))

  const save = useMutation({
    mutationFn: (input: WritingItemInput) => writing.import.updateItem(item.itemId, input),
    onSuccess: () => {
      notify.success(t('writing.edit.saved'))
      void invalidate()
      onSaved()
    },
    onError: (error) => setFailure(mapImportError(error)),
  })

  return (
    <>
      <PageHeader
        title={retired ? t('writing.edit.view') : t('writing.edit.title')}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{item.topic}</span>
            <Dot />
            <span>{item.cefrLevel}</span>
            <Dot />
            <WritingStatusBadge status={item.status} />
            <Dot />
            <span>{t('writing.edit.createdOn', { date: formatDate(item.createdAt) })}</span>
          </span>
        }
        actions={
          <>
            <Button asChild variant="ghost">
              <Link to="/question-bank?tab=writing">
                <ArrowLeft aria-hidden="true" size={18} weight="bold" />
                {t('writing.edit.back')}
              </Link>
            </Button>
            {!retired ? (
              <Button variant="destructive-soft" onClick={() => setRetireOpen(true)}>
                {t('writing.retire.action')}
              </Button>
            ) : null}
          </>
        }
      />
      <WritingItemForm
        initial={initial}
        topics={options.topics}
        saveLabel={t('writing.edit.save')}
        pendingLabel={t('writing.save.pending')}
        saving={save.isPending}
        readOnly={retired}
        requireChange
        serverIssues={failure?.kind === 'itemInvalid' ? failure.issues : []}
        cancelTo="/question-bank?tab=writing"
        banner={
          failure ? (
            <InlineAlert>
              <span>{writingFailureText(failure, t)}</span>
              {needsReload(failure) ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="ml-3"
                  onClick={() => {
                    setFailure(null)
                    void qc.invalidateQueries({ queryKey: writingKeys.item(item.itemId) })
                  }}
                >
                  {t('writing.preview.reload')}
                </Button>
              ) : null}
            </InlineAlert>
          ) : null
        }
        onSave={(input) => {
          setFailure(null)
          save.mutate(input)
        }}
      />
      <WritingRetireDialog itemId={retireOpen ? item.itemId : null} onClose={() => setRetireOpen(false)} onRetired={onSaved} onFailed={setFailure} />
    </>
  )
}
