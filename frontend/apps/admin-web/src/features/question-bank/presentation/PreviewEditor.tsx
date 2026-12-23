import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mergeIssues, validateListeningClip, type ImportIssue } from '@pela/domain'
import { useUseCases } from '@/app/useCases'
import { Button } from '@/core/ui/button'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { InlineAlert } from '@/core/ui/inline-alert'
import { notify } from '@/core/ui/notify'
import { UnsavedChangesGuard } from '@/core/ui/unsaved-changes-guard'
import { mapImportError, needsReload, type ImportFailure } from '../application/importErrors'
import { saveBlock } from '../application/saveReadiness'
import type { AudioState, ImportJob, ListeningOptions } from '../application/types'
import { ClipCard } from './ClipCard'
import { ImportIssuesPanel } from './ImportIssuesPanel'
import { ImportSteps } from './ImportSteps'
import { audioFailureText, failureText } from './listeningErrorText'
import { SaveBar } from './SaveBar'
import { useClipsDraft } from './useClipsDraft'
import { usePreviewLock } from './usePreviewLock'
import { listeningKeys, useInvalidateListening } from './useListeningData'

/**
 * Bản xem trước theo bài nghe (UC-19 bước 2–4, BR-37): sửa tại chỗ (tự lưu), lỗi theo dòng CSV, giọng từng người nói, tạo audio
 * từng bài (request đồng bộ, thẻ khác vẫn sửa được; "Đang tạo" do client giữ, API-39) và "Lưu vào kho" (một giao dịch).
 */
export function PreviewEditor({ job, options }: { job: ImportJob; options: ListeningOptions }) {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const qc = useQueryClient()
  const invalidate = useInvalidateListening()
  const { drafts, update, reset, discardPending, flush, status, failure: syncFailure, hasUnsaved } = useClipsDraft(job)

  const [generating, setGenerating] = useState<ReadonlySet<string>>(new Set())
  const [audioErrors, setAudioErrors] = useState<Record<string, ImportFailure>>({})
  const [staleMarks, setStaleMarks] = useState<ReadonlySet<string>>(new Set())
  const [serverIssues, setServerIssues] = useState<ImportIssue[]>([])
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)
  // Bản xem trước vừa bị sửa ở nơi khác (409 IMPORT_PREVIEW_CHANGED từ #51, job không còn sửa được…): khóa các bài tới khi tải lại
  // thành công, để không lần gửi nào mang bản nháp cũ đè lên bản của Admin khác (dùng chung với Writing).
  const { banner, setBanner, fail, stale, reload, reloading } = usePreviewLock({
    status,
    syncFailure,
    discardPending,
    reset,
    fetchItems: async () =>
      (await qc.fetchQuery({ queryKey: listeningKeys.job(job.jobId), queryFn: () => listening.import.getImport(job.jobId), staleTime: 0 })).clips.map((c) => c.draft),
    // Hộp thoại Xóa đang mở từ trước khi khóa: đóng, để không xác nhận xóa trên bản nháp cũ.
    onLock: () => setDeleteIndex(null),
    // Lỗi server, đánh dấu "cần tạo lại audio" và lỗi tạo audio gắn với bản nháp cũ.
    onReloaded: () => {
      setServerIssues([])
      setStaleMarks(new Set())
      setAudioErrors({})
    },
  })

  // Phản hồi của PATCH …/preview mang trạng thái audio từng bài của server: bỏ các đánh dấu "cần tạo lại" cũ do client giữ (API-39).
  useEffect(() => {
    if (status === 'saved') setStaleMarks((marks) => (marks.size === 0 ? marks : new Set()))
  }, [status])

  const rules = useMemo(() => ({ maxTranscriptChars: options.limits.maxTranscriptChars, maxSpeakers: options.limits.maxSpeakers, voices: options.voices }), [options])
  const clientIssues = useMemo(() => drafts.flatMap((d, i) => validateListeningClip(d, rules, i)), [drafts, rules])
  const inSync = status === 'idle' || status === 'saved'
  const issues = useMemo(() => mergeIssues(clientIssues, inSync ? job.issues : [], serverIssues), [clientIssues, inSync, job.issues, serverIssues])

  const jobClipFor = (code: string) => job.clips.find((c) => c.draft.clipCode === code)
  const viewClips = drafts.map((draft) => {
    const server = jobClipFor(draft.clipCode)
    const audio = server?.audio ?? { state: 'none' as AudioState, durationSec: null, audioUrl: null, fingerprint: null, error: null }
    let state: AudioState = audio.state
    // "Đang tạo" là trạng thái cục bộ trong lúc request chạy; tải lại trang thì lấy trạng thái thật từ GET job và không tự gọi lại.
    if (generating.has(draft.clipCode)) state = 'generating'
    else if (state === 'ready' && staleMarks.has(draft.clipCode)) state = 'stale'
    return { draft, audio, state }
  })
  const staleCount = viewClips.filter((v) => v.state === 'stale').length
  const blockJob: ImportJob = { ...job, clips: viewClips.map((v) => ({ draft: v.draft, audio: { ...v.audio, state: v.state }, savedClipId: null })) }
  const block = saveBlock(blockJob, issues)

  const setJob = (out: ImportJob) => qc.setQueryData(listeningKeys.job(job.jobId), out)

  const generate = async (index: number) => {
    const code = drafts[index]!.clipCode
    if (!(await flush())) return
    setAudioErrors(({ [code]: _removed, ...rest }) => rest)
    setGenerating((s) => new Set(s).add(code))
    try {
      await listening.import.generateAudio(job.jobId, index)
      setStaleMarks((s) => {
        const next = new Set(s)
        next.delete(code)
        return next
      })
    } catch (error) {
      const failure = mapImportError(error)
      // Lỗi cần tải lại (job đã đổi, không còn sửa được): khóa cả bản xem trước thay vì báo ở một bài.
      if (needsReload(failure)) fail(failure)
      else setAudioErrors((e) => ({ ...e, [code]: failure }))
    } finally {
      setGenerating((s) => {
        const next = new Set(s)
        next.delete(code)
        return next
      })
      void qc.invalidateQueries({ queryKey: listeningKeys.job(job.jobId) })
    }
  }

  const reprocess = useMutation({
    mutationFn: async (index: number) => {
      if (!(await flush())) throw new Error('sync')
      return listening.import.reprocess(job.jobId, index)
    },
    onSuccess: (out) => {
      setJob(out)
      notify.success(t('listening.clip.reprocessed'))
    },
    onError: (error) => fail(mapImportError(error)),
  })

  const save = useMutation({
    mutationFn: async () => {
      if (!(await flush())) throw new Error('sync')
      return listening.import.save(job.jobId)
    },
    onSuccess: (result) => {
      setBanner(null)
      notify.success(t('listening.save.done', { count: result.clipIds.length }))
      void invalidate()
    },
    onError: (error) => {
      const f = mapImportError(error)
      if (f.kind === 'audioOutOfDate') {
        // Server trả bài lệch audio: đánh dấu "Cần tạo lại audio"; không bài nào được lưu.
        setStaleMarks((s) => new Set([...s, ...f.clipIndexes.map((i) => drafts[i]?.clipCode).filter((c): c is string => !!c)]))
      }
      if (f.kind === 'hasErrors') setServerIssues(f.issues)
      fail(f)
      void qc.invalidateQueries({ queryKey: listeningKeys.job(job.jobId) })
    },
  })

  const confirmDelete = async () => {
    if (deleteIndex === null || stale) return
    update(drafts.filter((_, i) => i !== deleteIndex))
    setDeleteIndex(null)
    setServerIssues([])
    await flush()
  }

  const clipIssues = (index: number) => issues.filter((i) => i.clipIndex === index)

  return (
    <>
      <UnsavedChangesGuard dirty={hasUnsaved} />
      {/* Bước 3 sáng khi không còn lỗi; bước 2 hoàn thành lúc đó. */}
      <ImportSteps step={issues.length > 0 ? 2 : 3} />
      <ImportIssuesPanel issues={issues} />
      {banner ? (
        <div className="mx-7 mt-5">
          <InlineAlert>
            <span>{failureText(banner, t)}</span>
            {/* Lỗi nào cũng giữ nút Tải lại khi bản xem trước đang khóa (vd. tải lại vừa lỗi mạng). */}
            {stale ? (
              <Button variant="secondary" size="sm" className="ml-3" disabled={reloading} onClick={() => void reload()}>
                {t('listening.preview.reload')}
              </Button>
            ) : null}
          </InlineAlert>
        </div>
      ) : null}
      {staleCount > 0 ? (
        <div className="mx-7 mt-5">
          {/* API-39, AS-16: audio cũ không còn khớp nội dung (kể cả sau khi đổi cách tính dấu vân tay ở PR #45): phải tạo lại trước khi lưu. */}
          <InlineAlert tone="info">{t('listening.preview.staleAudio', { count: staleCount })}</InlineAlert>
        </div>
      ) : null}
      {status === 'failed' && syncFailure && !banner ? (
        <div className="mx-7 mt-5">
          <InlineAlert>
            {needsReload(syncFailure) ? (
              // Tự lưu bị từ chối vì bản trên server đã đổi: "Thử lại" sẽ gửi lại bản cũ, nên chỉ cho tải lại.
              <>
                <span>{failureText(syncFailure, t)}</span>
                <Button variant="secondary" size="sm" className="ml-3" disabled={reloading} onClick={() => void reload()}>
                  {t('listening.preview.reload')}
                </Button>
              </>
            ) : (
              <>
                <span>{t('listening.preview.failed')}</span>
                <Button variant="secondary" size="sm" className="ml-3" onClick={() => void flush()}>
                  {t('listening.preview.retry')}
                </Button>
              </>
            )}
          </InlineAlert>
        </div>
      ) : null}

      {viewClips.map(({ draft, audio, state }, index) => {
        const mine = clipIssues(index)
        const code = draft.clipCode
        const blockedReason = stale
          ? t('listening.audio.blockedReload')
          : mine.length > 0
            ? t('listening.audio.blockedIssues', { count: mine.length })
            : status === 'dirty' || status === 'saving'
              ? t('listening.audio.blockedSaving')
              : null
        const error = audioErrors[code]
        return (
          <ClipCard
            key={code || index}
            index={index}
            total={drafts.length}
            draft={draft}
            audio={audio}
            audioState={state}
            generating={generating.has(code)}
            // Khóa khi bản xem trước cần tải lại và trong lúc đang lưu (chữ gõ lúc chờ server sẽ không được lưu vào kho).
            locked={stale || save.isPending || generating.has(code)}
            issues={mine}
            voices={options.voices}
            topics={options.topics}
            audioBlockedReason={blockedReason}
            audioError={error ? audioFailureText(error, t) : state === 'failed' || audio.error ? t('listening.audio.state.failed') : null}
            onChange={(next) => {
              setServerIssues([])
              update(drafts.map((d, i) => (i === index ? next : d)))
            }}
            onDelete={() => setDeleteIndex(index)}
            onReprocess={listening.catalog.capabilities.clipReprocess ? () => reprocess.mutate(index) : undefined}
            onGenerate={() => void generate(index)}
            onAudioError={() => void qc.invalidateQueries({ queryKey: listeningKeys.job(job.jobId) })}
          />
        )
      })}
      <div className="h-6" />
      <SaveBar ns="listening" block={stale ? { kind: 'readOnly' } : block} sync={status} saving={save.isPending} onSave={() => save.mutate()} />
      <ConfirmDialog
        // Bản xem trước bị khóa (kể cả do tự lưu bị từ chối) thì hộp thoại không mở.
        open={deleteIndex !== null && !stale}
        onOpenChange={(open) => !open && setDeleteIndex(null)}
        title={t('listening.clip.deleteTitle')}
        description={t('listening.clip.deleteBody')}
        confirmLabel={t('listening.clip.deleteConfirm')}
        pendingLabel={t('listening.clip.deletePending')}
        destructive
        onConfirm={() => void confirmDelete()}
      />
    </>
  )
}

