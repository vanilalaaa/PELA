import { useMutation } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mergeWritingIssues, validateWritingItems } from '@pela/domain'
import { useQueryClient } from '@tanstack/react-query'
import { useUseCases } from '@/app/useCases'
import { Button } from '@/core/ui/button'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { InlineAlert } from '@/core/ui/inline-alert'
import { notify } from '@/core/ui/notify'
import { UnsavedChangesGuard } from '@/core/ui/unsaved-changes-guard'
import { mapImportError, needsReload, type ImportFailure } from '../application/importErrors'
import type { WritingIssue, WritingItemDraft, WritingJob, WritingOptions } from '../application/writingTypes'
import { writingSaveBlock } from '../application/writingSaveReadiness'
import { ImportSteps } from './ImportSteps'
import { SaveBar } from './SaveBar'
import { useInvalidateWriting, writingKeys } from './useWritingData'
import { useWritingDraft } from './useWritingDraft'
import { WritingIssuesPanel } from './WritingIssuesPanel'
import { WritingItemCard } from './WritingItemCard'
import { writingFailureText } from './writingErrorText'
import { fileWarnings, hasInFileDuplicate } from '../application/writingWarnings'

const NO_ISSUES: readonly WritingIssue[] = []

/**
 * Bản xem trước theo thẻ đề (UC-19 bước 2): sửa tại chỗ (tự lưu), "Xóa thẻ", "Xử lý lại" từng thẻ. Thẻ chưa sửa thì xử lý lại
 * ngay; thẻ đã sửa phải xác nhận vì thay đổi sẽ bị thay bằng kết quả mới.
 */
export function WritingPreviewEditor({ job, options }: { job: WritingJob; options: WritingOptions }) {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const invalidate = useInvalidateWriting()
  const { drafts, update, replace, reset, flush, status, failure: syncFailure, hasUnsaved } = useWritingDraft(job)
  const qc = useQueryClient()
  const [serverIssues, setServerIssues] = useState<WritingIssue[]>([])
  const [banner, setBanner] = useState<ImportFailure | null>(null)
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)
  const [reprocessAsk, setReprocessAsk] = useState<number | null>(null)
  const [reprocessing, setReprocessing] = useState<number | null>(null)

  const rules = useMemo(() => ({ topics: options.topics }), [options.topics])
  const clientIssues = useMemo(() => validateWritingItems(drafts, rules), [drafts, rules])
  const inSync = status === 'idle' || status === 'saved'
  // Cảnh báo không chặn lưu (PR #45): cả tệp ở đầu trang, trùng trong tệp ở từng thẻ; chỉ khi bản xem trước khớp với server.
  const fileWarningCodes = inSync ? fileWarnings(job.warnings) : []
  const issues = useMemo(() => mergeWritingIssues(clientIssues, inSync ? job.issues : [], serverIssues), [clientIssues, inSync, job.issues, serverIssues])

  const reprocess = useMutation({
    mutationFn: async (index: number) => {
      if (!(await flush())) throw new Error('sync')
      return writing.import.reprocess(job.jobId, index)
    },
    onMutate: (index) => setReprocessing(index),
    onSuccess: (out, index) => {
      // Cảnh báo cả job (chưa kiểm trùng, trùng trong tệp) do server tính lại: đưa job mới vào cache.
      qc.setQueryData(writingKeys.job(job.jobId), out)
      replace(out.items)
      notify.success(t('writing.card.reprocessed', { n: index + 1 }))
    },
    onError: (error) => setBanner(mapImportError(error)),
    onSettled: () => setReprocessing(null),
  })

  const save = useMutation({
    mutationFn: async () => {
      if (!(await flush())) throw new Error('sync')
      return writing.import.save(job.jobId)
    },
    onSuccess: (result) => {
      setBanner(null)
      notify.success(t('writing.save.done', { count: result.itemIds.length }))
      void invalidate()
    },
    onError: (error) => {
      const failure = mapImportError(error)
      // Lỗi theo thẻ của server: hiện dưới ô. Lỗi AI (503): giữ nguyên bản xem trước để lưu lại.
      if (failure.kind === 'itemInvalid') setServerIssues(failure.issues)
      setBanner(failure)
      void qc.invalidateQueries({ queryKey: writingKeys.job(job.jobId) })
    },
  })
  const block = writingSaveBlock(job.status, drafts.length, issues)

  // Bản xem trước vừa bị sửa ở nơi khác (409 khi lưu hoặc khi tự lưu): khóa các thẻ tới khi tải lại, để không lần gửi nào
  // mang bản nháp cũ đè lên bản của Admin khác.
  const stale = (banner !== null && needsReload(banner)) || (status === 'failed' && syncFailure !== null && needsReload(syncFailure))
  const [reloading, setReloading] = useState(false)
  /** Tải lại: đọc job mới từ server và thay toàn bộ thẻ; mọi thay đổi chưa lưu ở máy này bị bỏ. */
  const reload = async () => {
    setReloading(true)
    try {
      const fresh = await qc.fetchQuery({ queryKey: writingKeys.job(job.jobId), queryFn: () => writing.import.getImport(job.jobId), staleTime: 0 })
      reset(fresh.items)
      setBanner(null)
      setServerIssues([])
    } catch (error) {
      setBanner(mapImportError(error))
    } finally {
      setReloading(false)
    }
  }

  const draftsRef = useRef(drafts)
  useEffect(() => {
    draftsRef.current = drafts
  })
  const { mutate: runReprocess } = reprocess
  const onChange = useCallback(
    (index: number, next: WritingItemDraft) => {
      setServerIssues([])
      update((prev) => prev.map((d, i) => (i === index ? next : d)))
    },
    [update],
  )
  const onDelete = useCallback((index: number) => setDeleteIndex(index), [])
  const onReprocess = useCallback((index: number) => (draftsRef.current[index]?.edited ? setReprocessAsk(index) : runReprocess(index)), [runReprocess])
  const issuesByCard = useMemo(() => {
    const byCard = new Map<number, typeof issues>()
    for (const issue of issues) byCard.set(issue.itemIndex, [...(byCard.get(issue.itemIndex) ?? []), issue])
    return byCard
  }, [issues])

  const confirmDelete = async () => {
    if (deleteIndex === null) return
    update(drafts.filter((_, i) => i !== deleteIndex))
    setDeleteIndex(null)
    setServerIssues([])
    await flush()
  }

  return (
    <>
      <UnsavedChangesGuard dirty={hasUnsaved} />
      <ImportSteps ns="writing" last="save" step={issues.length > 0 || drafts.length === 0 ? 2 : 3} />
      <WritingIssuesPanel issues={issues} />
      {banner ? (
        <div className="mx-7 mt-5">
          <InlineAlert>
            <span>{writingFailureText(banner, t)}</span>
            {needsReload(banner) ? (
              <Button variant="secondary" size="sm" className="ml-3" disabled={reloading} onClick={() => void reload()}>
                {t('writing.preview.reload')}
              </Button>
            ) : null}
          </InlineAlert>
        </div>
      ) : null}
      {status === 'failed' && syncFailure && !banner ? (
        <div className="mx-7 mt-5">
          <InlineAlert>
            {needsReload(syncFailure) ? (
              // Tự lưu bị từ chối vì bản trên server đã đổi: "Thử lại" sẽ gửi lại bản cũ, nên chỉ cho tải lại.
              <>
                <span>{writingFailureText(syncFailure, t)}</span>
                <Button variant="secondary" size="sm" className="ml-3" disabled={reloading} onClick={() => void reload()}>
                  {t('writing.preview.reload')}
                </Button>
              </>
            ) : (
              <>
                <span>{t('writing.preview.failed')}</span>
                <Button variant="secondary" size="sm" className="ml-3" onClick={() => void flush()}>
                  {t('writing.preview.retry')}
                </Button>
              </>
            )}
          </InlineAlert>
        </div>
      ) : null}
      {drafts.length === 0 ? (
        <div className="mx-7 mt-5">
          <InlineAlert tone="info">{t('writing.preview.empty')}</InlineAlert>
        </div>
      ) : null}
      {fileWarningCodes.length > 0 ? (
        <section aria-label={t('writing.warnings.title')} className="mx-7 mt-5 flex flex-col gap-2">
          {fileWarningCodes.map((code) => (
            <InlineAlert key={code} tone="info">
              {t(`writing.warnings.${code}`)}
            </InlineAlert>
          ))}
        </section>
      ) : null}

      {drafts.map((draft, index) => (
        <WritingItemCard
          key={index}
          index={index}
          draft={draft}
          issues={issuesByCard.get(index) ?? NO_ISSUES}
          topics={options.topics}
          locked={stale || reprocessing === index}
          reprocessing={reprocessing === index}
          inFileDuplicate={inSync && hasInFileDuplicate(job.warnings, index)}
          onChange={onChange}
          onDelete={onDelete}
          onReprocess={onReprocess}
        />
      ))}
      <div className="h-6" />
      <SaveBar ns="writing" block={block} sync={status} saving={save.isPending} onSave={() => !stale && save.mutate()} />
      <ConfirmDialog
        open={deleteIndex !== null}
        onOpenChange={(open) => !open && setDeleteIndex(null)}
        title={t('writing.card.deleteTitle')}
        description={t('writing.card.deleteBody')}
        confirmLabel={t('writing.card.deleteConfirm')}
        pendingLabel={t('writing.card.deletePending')}
        destructive
        onConfirm={() => void confirmDelete()}
      />
      <ConfirmDialog
        open={reprocessAsk !== null}
        onOpenChange={(open) => !open && setReprocessAsk(null)}
        title={t('writing.card.reprocessTitle')}
        description={t('writing.card.reprocessBody')}
        confirmLabel={t('writing.card.reprocessConfirm')}
        pendingLabel={t('writing.card.reprocessing')}
        onConfirm={() => {
          const index = reprocessAsk
          setReprocessAsk(null)
          if (index !== null) reprocess.mutate(index)
        }}
      />
    </>
  )
}
