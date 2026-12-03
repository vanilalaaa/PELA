import { ArrowLeft, CircleNotch } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useSearchParams } from 'react-router'
import { useUseCases } from '@/app/useCases'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { Badge } from '@/core/ui/badge'
import { Button } from '@/core/ui/button'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { ErrorState } from '@/core/ui/error-state'
import { InlineAlert } from '@/core/ui/inline-alert'
import { LoadingButton } from '@/core/ui/loading-button'
import { notify } from '@/core/ui/notify'
import { PageHeader } from '@/core/ui/page-header'
import { Skeleton } from '@/core/ui/skeleton'
import { mapImportError } from '../application/importErrors'
import type { WritingJob, WritingOptions } from '../application/writingTypes'
import { ImportSteps } from './ImportSteps'
import { useInvalidateWriting, useWritingJob, useWritingOptions, writingKeys } from './useWritingData'
import { WritingNotConnected } from './WritingNotConnected'
import { WritingPreviewEditor } from './WritingPreviewEditor'
import { WritingUploadStep } from './WritingUploadStep'
import { writingFailureText } from './writingErrorText'

/**
 * Nhập Writing: `/question-bank/new/writing?job=<id>`. Chưa có `job` → tải tệp; có `job` → theo dõi job nền và vào đúng bản xem
 * trước (rời trang và quay lại, hoặc mở từ danh sách, vẫn giữ nguyên). Job lỗi: Thử lại / Nhập thủ công (mock) / Chọn lại tệp;
 * job đã hủy: chỉ xem.
 */
export function WritingImportPage() {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const [params, setParams] = useSearchParams()
  const jobId = params.get('job')
  const options = useWritingOptions()
  const invalidate = useInvalidateWriting()
  const job = useWritingJob(writing.connected ? jobId : null)
  const [cancelOpen, setCancelOpen] = useState(false)
  useDocumentTitle(t('writing.newTitle'))

  const setJob = (id: string | null) => setParams(id ? { job: id } : {}, { replace: true })

  const cancel = useMutation({
    mutationFn: (id: string) => writing.import.cancel(id),
    onSuccess: () => {
      setCancelOpen(false)
      void invalidate()
    },
    onError: (error) => {
      setCancelOpen(false)
      notify.error(writingFailureText(mapImportError(error), t))
      void invalidate()
    },
  })

  const data = job.data
  const cancellable = data && (data.status === 'queued' || data.status === 'processing' || data.status === 'preview_ready')

  return (
    <>
      <PageHeader
        title={t('writing.newTitle')}
        description={t('writing.newSubtitle')}
        actions={
          <>
            <Button asChild variant="ghost">
              <Link to="/question-bank?tab=writing">
                <ArrowLeft aria-hidden="true" size={18} weight="bold" />
                {t('writing.back')}
              </Link>
            </Button>
            {cancellable ? (
              <Button variant="secondary" onClick={() => setCancelOpen(true)}>
                {t('writing.job.cancelAction')}
              </Button>
            ) : null}
          </>
        }
      />
      {!writing.connected ? (
        <WritingNotConnected />
      ) : (
        <>
          {/* Bản xem trước tự hiện thanh bước theo số lỗi hiện tại. */}
          {data?.status === 'preview_ready' ? null : <ImportSteps ns="writing" last="save" step={data?.status === 'saved' ? 3 : 1} />}
          <Body jobId={jobId} job={job} onUploaded={(j) => setJob(j.jobId)} onRestart={() => setJob(null)} options={options} />
        </>
      )}
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('writing.job.cancelTitle')}
        description={t('writing.job.cancelBody')}
        confirmLabel={t('writing.job.cancelConfirm')}
        cancelLabel={t('writing.job.cancelKeep')}
        pendingLabel={t('writing.job.cancelPending')}
        destructive
        pending={cancel.isPending}
        onConfirm={() => jobId && cancel.mutate(jobId)}
      />
    </>
  )
}

function Body({
  jobId,
  job,
  options,
  onUploaded,
  onRestart,
}: {
  jobId: string | null
  job: ReturnType<typeof useWritingJob>
  options: WritingOptions
  onUploaded: (job: WritingJob) => void
  onRestart: () => void
}) {
  const { t } = useTranslation()
  if (!jobId) return <WritingUploadStep options={options} onUploaded={onUploaded} />
  if (job.isError && !job.data) {
    return (
      <div className="px-7 py-6">
        <ErrorState title={t('writing.job.loadFailed')} description={writingFailureText(mapImportError(job.error), t)} onRetry={() => void job.refetch()} retrying={job.isFetching} />
      </div>
    )
  }
  const data = job.data
  if (!data) {
    return (
      <div className="flex flex-col gap-3 px-7 py-6" aria-busy="true">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  switch (data.status) {
    case 'queued':
    case 'processing':
      return (
        <output className="mx-7 my-6 flex flex-col items-center gap-3 rounded-2xl border border-gray-200 px-6 py-16 text-center">
          <CircleNotch aria-hidden="true" size={32} weight="bold" className="animate-spin text-blue-500" />
          <p className="font-display text-heading font-bold text-gray-900">{t(`writing.job.${data.status}`)}</p>
          <p className="text-gray-500">{t('writing.job.leaveNote')}</p>
        </output>
      )
    case 'failed':
      return <FailedJob job={data} onRestart={onRestart} />
    case 'cancelled':
      return (
        <div className="flex flex-col items-start gap-4 px-7 py-6">
          <Badge tone="neutral">{t('writing.job.cancelled')}</Badge>
          <InlineAlert tone="info">{t('writing.job.cancelledNote')}</InlineAlert>
          <Button variant="secondary" onClick={onRestart}>
            {t('writing.job.chooseAgain')}
          </Button>
        </div>
      )
    case 'saved':
      return <SavedResult job={data} />
    default:
      return <WritingPreviewEditor job={data} options={options} />
  }
}

/** Job lỗi (UC-19 E2): Thử lại (xử lý lại cả job), Nhập thủ công (chỉ khi catalog khai `manualEntry`, tức mock) hoặc chọn lại tệp. */
function FailedJob({ job, onRestart }: { job: WritingJob; onRestart: () => void }) {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const qc = useQueryClient()
  const retry = useMutation({
    mutationFn: () => writing.import.reprocess(job.jobId, null),
    onSuccess: (out) => qc.setQueryData(writingKeys.job(job.jobId), out),
    onError: (error) => notify.error(writingFailureText(mapImportError(error), t)),
  })
  return (
    <div className="flex flex-col items-start gap-4 px-7 py-6">
      <InlineAlert>
        <p className="font-extrabold">{t('writing.job.failedTitle')}</p>
        <p>{t(`writing.job.failedCode.${job.error === 'EXTRACTION_FAILED' ? 'EXTRACTION_FAILED' : 'default'}`)}</p>
      </InlineAlert>
      <div className="flex items-center gap-3">
        <LoadingButton loading={retry.isPending} loadingLabel={t('writing.job.retrying')} onClick={() => retry.mutate()}>
          {t('writing.job.retry')}
        </LoadingButton>
        {writing.catalog.capabilities.manualEntry ? (
          <Button asChild variant="secondary">
            <Link to="/question-bank/new/writing/manual">{t('writing.job.manual')}</Link>
          </Button>
        ) : null}
        <Button variant="ghost" onClick={onRestart}>
          {t('writing.job.chooseAgain')}
        </Button>
      </div>
    </div>
  )
}

/** Sau khi lưu: các đề cùng topic và level → danh sách lọc theo đó; khác nhau → danh sách không lọc. */
function SavedResult({ job }: { job: WritingJob }) {
  const groups = new Set(job.items.map((i) => `${i.topic}|${i.cefrLevel}`))
  const first = job.items[0]
  const query = new URLSearchParams({ tab: 'writing' })
  if (first && groups.size === 1) {
    query.set('topic', first.topic)
    query.set('cefrLevel', first.cefrLevel)
  }
  return <Navigate to={`/question-bank?${query.toString()}`} replace />
}
