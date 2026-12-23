import { useMutation } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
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
 * Bản xem trước theo thẻ đề (UC-19 bước 2): sửa tại chỗ (tự lưu), "Xóa thẻ", "Xử lý lại" từng thẻ. "Xử lý lại" chỉ kiểm lại
 * đề trùng của thẻ (nội dung đã sửa được giữ) nên chạy ngay, không hỏi.
 */
export function WritingPreviewEditor({ job, options }: { job: WritingJob; options: WritingOptions }) {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const invalidate = useInvalidateWriting()
  const { drafts, update, replace, reset, discardPending, flush, status, failure: syncFailure, hasUnsaved } = useWritingDraft(job)
  const qc = useQueryClient()
  const [serverIssues, setServerIssues] = useState<WritingIssue[]>([])
  const [banner, setBanner] = useState<ImportFailure | null>(null)
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)
  const [reprocessing, setReprocessing] = useState<number | null>(null)
  // Khóa thẻ vì bản trên server đã đổi: chỉ mở khi tải lại thành công (tải lại lỗi, vd. mất mạng, vẫn giữ khóa).
  const [staleLock, setStaleLock] = useState(false)
  const fail = useCallback(
    (failure: ImportFailure) => {
      setBanner(failure)
      if (!needsReload(failure)) return
      setStaleLock(true)
      // Lần tự lưu đã hẹn (chữ gõ trước khi khóa) sẽ gửi bản nháp cũ đè lên bản của Admin khác: hủy.
      discardPending()
      // Hộp thoại Xóa đang mở từ trước khi khóa: đóng, để không xác nhận xóa trên bản nháp cũ.
      setDeleteIndex(null)
    },
    [discardPending],
  )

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
    onError: (error) => fail(mapImportError(error)),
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
      fail(failure)
      void qc.invalidateQueries({ queryKey: writingKeys.job(job.jobId) })
    },
  })
  const block = writingSaveBlock(job.status, drafts.length, issues)

  // Bản xem trước vừa bị sửa ở nơi khác (409 khi lưu hoặc khi tự lưu): khóa các thẻ tới khi tải lại thành công, để không lần
  // gửi nào mang bản nháp cũ đè lên bản của Admin khác.
  const stale = staleLock || (status === 'failed' && syncFailure !== null && needsReload(syncFailure))
  const [reloading, setReloading] = useState(false)
  /** Tải lại: đọc job mới từ server và thay toàn bộ thẻ; mọi thay đổi chưa lưu ở máy này bị bỏ. Lỗi thì giữ thẻ và khóa. */
  const reload = async () => {
    setReloading(true)
    try {
      const fresh = await qc.fetchQuery({ queryKey: writingKeys.job(job.jobId), queryFn: () => writing.import.getImport(job.jobId), staleTime: 0 })
      reset(fresh.items)
      setBanner(null)
      setStaleLock(false)
      setServerIssues([])
    } catch (error) {
      fail(mapImportError(error))
    } finally {
      setReloading(false)
    }
  }

  const { mutate: runReprocess } = reprocess
  const onChange = useCallback(
    (index: number, next: WritingItemDraft) => {
      setServerIssues([])
      update((prev) => prev.map((d, i) => (i === index ? next : d)))
    },
    [update],
  )
  const onDelete = useCallback((index: number) => setDeleteIndex(index), [])
  // Backend chỉ kiểm lại đề trùng, giữ nguyên nội dung đã sửa: không cần hỏi lại.
  const onReprocess = useCallback((index: number) => runReprocess(index), [runReprocess])
  const issuesByCard = useMemo(() => {
    const byCard = new Map<number, typeof issues>()
    for (const issue of issues) byCard.set(issue.itemIndex, [...(byCard.get(issue.itemIndex) ?? []), issue])
    return byCard
  }, [issues])

  const confirmDelete = async () => {
    if (deleteIndex === null || stale) return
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
            {/* Lỗi nào cũng giữ nút Tải lại khi thẻ đang khóa (vd. tải lại vừa lỗi mạng). */}
            {stale ? (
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
          // Khóa cả lúc đang lưu: chữ gõ trong lúc chờ server sẽ không được lưu vào kho.
          locked={stale || save.isPending || reprocessing === index}
          reprocessing={reprocessing === index}
          inFileDuplicate={inSync && hasInFileDuplicate(job.warnings, index)}
          onChange={onChange}
          onDelete={onDelete}
          onReprocess={onReprocess}
        />
      ))}
      <div className="h-6" />
      <SaveBar ns="writing" block={stale ? { kind: 'readOnly' } : block} sync={status} saving={save.isPending} onSave={() => save.mutate()} />
      <ConfirmDialog
        // Thẻ bị khóa (kể cả do tự lưu bị từ chối) thì hộp thoại không mở.
        open={deleteIndex !== null && !stale}
        onOpenChange={(open) => !open && setDeleteIndex(null)}
        title={t('writing.card.deleteTitle')}
        description={t('writing.card.deleteBody')}
        confirmLabel={t('writing.card.deleteConfirm')}
        pendingLabel={t('writing.card.deletePending')}
        destructive
        onConfirm={() => void confirmDelete()}
      />
    </>
  )
}
