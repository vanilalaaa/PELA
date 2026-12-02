import { ArrowLeft, CircleNotch } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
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
import { notify } from '@/core/ui/notify'
import { PageHeader } from '@/core/ui/page-header'
import { Skeleton } from '@/core/ui/skeleton'
import { mapImportError } from '../application/importErrors'
import type { ImportJob } from '../application/types'
import { ImportSteps } from './ImportSteps'
import { failureText } from './listeningErrorText'
import { PreviewEditor } from './PreviewEditor'
import { UploadStep } from './UploadStep'
import { useImportJob, useInvalidateListening, useListeningOptions } from './useListeningData'

/**
 * Nhập Listening: `/question-bank/new/listening?job=<id>`. Chưa có `job` → tải tệp; có `job` → theo dõi job nền và vào đúng bản
 * xem trước (rời trang và quay lại, hoặc mở từ danh sách, vẫn giữ nguyên). Job lỗi: "Chọn lại tệp"; job đã hủy: chỉ xem.
 */
export function ListeningImportPage() {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const [params, setParams] = useSearchParams()
  const jobId = params.get('job')
  const options = useListeningOptions()
  const invalidate = useInvalidateListening()
  const job = useImportJob(jobId)
  const [cancelOpen, setCancelOpen] = useState(false)
  useDocumentTitle(t('listening.newTitle'))

  const setJob = (id: string | null) => setParams(id ? { job: id } : {}, { replace: true })

  const cancel = useMutation({
    mutationFn: (id: string) => listening.import.cancel(id),
    onSuccess: () => {
      setCancelOpen(false)
      void invalidate()
    },
    onError: (error) => {
      setCancelOpen(false)
      notify.error(failureText(mapImportError(error), t))
      void invalidate()
    },
  })

  const data = job.data
  const cancellable = data && (data.status === 'queued' || data.status === 'processing' || data.status === 'preview_ready')

  return (
    <>
      <PageHeader
        title={t('listening.newTitle')}
        description={t('listening.newSubtitle')}
        actions={
          <>
            <Button asChild variant="ghost">
              <Link to="/question-bank?tab=listening">
                <ArrowLeft aria-hidden="true" size={18} weight="bold" />
                {t('listening.back')}
              </Link>
            </Button>
            {cancellable ? (
              <Button variant="secondary" onClick={() => setCancelOpen(true)}>
                {t('listening.job.cancelAction')}
              </Button>
            ) : null}
          </>
        }
      />
      <ImportSteps step={!data ? 1 : data.status === 'preview_ready' ? (data.issues.length > 0 || data.clips.some((c) => c.audio.state !== 'ready') ? 2 : 3) : data.status === 'saved' ? 3 : 1} />
      <Body jobId={jobId} job={job} onUploaded={(j) => setJob(j.jobId)} onRestart={() => setJob(null)} options={options} />
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('listening.job.cancelTitle')}
        description={t('listening.job.cancelBody')}
        confirmLabel={t('listening.job.cancelConfirm')}
        cancelLabel={t('listening.job.cancelKeep')}
        pendingLabel={t('listening.job.cancelPending')}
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
  job: ReturnType<typeof useImportJob>
  options: ReturnType<typeof useListeningOptions>
  onUploaded: (job: ImportJob) => void
  onRestart: () => void
}) {
  const { t } = useTranslation()
  if (!jobId) return <UploadStep options={options} onUploaded={onUploaded} />
  if (job.isError && !job.data) {
    const failure = mapImportError(job.error)
    return (
      <div className="px-7 py-6">
        <ErrorState title={t('listening.job.loadFailed')} description={failureText(failure, t)} onRetry={() => void job.refetch()} retrying={job.isFetching} />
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
          <p className="font-display text-heading font-bold text-gray-900">{t(`listening.job.${data.status}`)}</p>
          <p className="text-gray-500">{t('listening.job.leaveNote')}</p>
        </output>
      )
    case 'failed':
      return (
        <div className="flex flex-col items-start gap-4 px-7 py-6">
          <InlineAlert>
            <p className="font-extrabold">{t('listening.job.failedTitle')}</p>
            <p>{t(`listening.job.failedCode.${data.error === 'WRONG_COLUMNS' || data.error === 'NO_CLIPS' ? data.error : 'default'}`)}</p>
          </InlineAlert>
          <Button onClick={onRestart}>{t('listening.job.chooseAgain')}</Button>
        </div>
      )
    case 'cancelled':
      return (
        <div className="flex flex-col items-start gap-4 px-7 py-6">
          <Badge tone="neutral">{t('listening.job.cancelled')}</Badge>
          <InlineAlert tone="info">{t('listening.job.cancelledNote')}</InlineAlert>
          <Button variant="secondary" onClick={onRestart}>
            {t('listening.job.chooseAgain')}
          </Button>
        </div>
      )
    case 'saved':
      return <SavedResult job={data} />
    default:
      return <PreviewEditor job={data} options={options} />
  }
}

/**
 * Sau khi lưu: các bài cùng topic và level → danh sách lọc theo đó; khác nhau → danh sách không lọc. Khi danh sách chưa nối API
 * (chế độ API) thì mở trang tóm tắt, không chuyển sang danh sách mock.
 */
function SavedResult({ job }: { job: ImportJob }) {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const saved = job.clips.filter((c) => c.savedClipId)
  if (listening.catalogConnected) {
    const groups = new Set(saved.map((c) => `${c.draft.topic}|${c.draft.cefrLevel}`))
    const first = saved[0]?.draft
    const query = new URLSearchParams({ tab: 'listening' })
    if (first && groups.size === 1) {
      query.set('topic', first.topic)
      query.set('cefrLevel', first.cefrLevel)
    }
    return <Navigate to={`/question-bank?${query.toString()}`} replace />
  }
  return (
    <div className="flex flex-col gap-4 px-7 py-6">
      <InlineAlert tone="info">{t('listening.save.devBanner')}</InlineAlert>
      <h2 className="font-display text-heading font-bold text-gray-900">{t('listening.save.summaryTitle', { count: saved.length })}</h2>
      <p className="text-gray-700">{t('listening.save.summaryBody')}</p>
      <ul className="flex flex-col gap-2">
        {saved.map((c) => (
          <li key={c.savedClipId}>
            <Link className="font-bold text-blue-700 hover:underline" to={`/question-bank/listening/${c.savedClipId}`}>
              {c.draft.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
