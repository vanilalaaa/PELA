import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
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
import { failureText } from './listeningErrorText'
import { SaveBar } from './SaveBar'
import { useClipsDraft } from './useClipsDraft'
import { listeningKeys, useInvalidateListening } from './useListeningData'

/**
 * Bản xem trước theo bài nghe (UC-19 bước 2–4, BR-37): sửa tại chỗ (tự lưu), lỗi theo dòng CSV, giọng từng người nói, tạo audio
 * từng bài (chạy nền ở server, thẻ khác vẫn sửa được) và "Lưu vào kho" (một giao dịch).
 */
/** Lỗi khi tạo audio: 429, thiếu giọng, bài còn lỗi và mất mạng có câu riêng; còn lại là "Tạo audio thất bại. Vui lòng thử lại.". */
function audioFailureText(f: ImportFailure, t: TFunction): string {
  switch (f.kind) {
    case 'rateLimited':
    case 'voiceRequired':
    case 'clipInvalid':
    case 'network':
    case 'notEditable':
    case 'notFound':
      return failureText(f, t)
    default:
      return t('listening.audio.state.failed')
  }
}

export function PreviewEditor({ job, options }: { job: ImportJob; options: ListeningOptions }) {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const qc = useQueryClient()
  const invalidate = useInvalidateListening()
  const { drafts, update, flush, status, failure: syncFailure, hasUnsaved } = useClipsDraft(job)

  const [generating, setGenerating] = useState<ReadonlySet<string>>(new Set())
  const [audioErrors, setAudioErrors] = useState<Record<string, ImportFailure>>({})
  const [staleMarks, setStaleMarks] = useState<ReadonlySet<string>>(new Set())
  const [serverIssues, setServerIssues] = useState<ImportIssue[]>([])
  const [banner, setBanner] = useState<ImportFailure | null>(null)
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)

  const rules = useMemo(() => ({ maxTranscriptChars: options.limits.maxTranscriptChars, maxSpeakers: options.limits.maxSpeakers, voices: options.voices }), [options])
  const clientIssues = useMemo(() => drafts.flatMap((d, i) => validateListeningClip(d, rules, i)), [drafts, rules])
  const inSync = status === 'idle' || status === 'saved'
  const issues = useMemo(() => mergeIssues(clientIssues, inSync ? job.issues : [], serverIssues), [clientIssues, inSync, job.issues, serverIssues])

  const jobClipFor = (code: string) => job.clips.find((c) => c.draft.clipCode === code)
  const viewClips = drafts.map((draft) => {
    const server = jobClipFor(draft.clipCode)
    const audio = server?.audio ?? { state: 'none' as AudioState, durationSec: null, audioUrl: null, fingerprint: null, error: null }
    let state: AudioState = audio.state
    if (generating.has(draft.clipCode)) state = 'generating'
    else if (state === 'ready' && staleMarks.has(draft.clipCode)) state = 'stale'
    return { draft, audio, state }
  })
  const blockJob: ImportJob = { ...job, clips: viewClips.map((v) => ({ draft: v.draft, audio: { ...v.audio, state: v.state }, savedClipId: null })) }
  const block = saveBlock(blockJob, issues)

  const setJob = (out: ImportJob) => qc.setQueryData(listeningKeys.job(job.jobId), out)
  const bannerFor = (f: ImportFailure) => setBanner(f)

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
      setAudioErrors((e) => ({ ...e, [code]: mapImportError(error) }))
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
    onError: (error) => bannerFor(mapImportError(error)),
  })

  const save = useMutation({
    mutationFn: async () => {
      if (!(await flush())) throw new Error('sync')
      return listening.import.save(job.jobId)
    },
    onSuccess: (result) => {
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
      setBanner(f)
      void qc.invalidateQueries({ queryKey: listeningKeys.job(job.jobId) })
    },
  })

  const confirmDelete = async () => {
    if (deleteIndex === null) return
    update(drafts.filter((_, i) => i !== deleteIndex))
    setDeleteIndex(null)
    setServerIssues([])
    await flush()
  }

  const clipIssues = (index: number) => issues.filter((i) => i.clipIndex === index)

  return (
    <>
      <UnsavedChangesGuard dirty={hasUnsaved} />
      <ImportIssuesPanel issues={issues} />
      {banner ? (
        <div className="mx-7 mt-5">
          <InlineAlert>
            <span>{failureText(banner, t)}</span>
            {needsReload(banner) ? (
              <Button
                variant="secondary"
                size="sm"
                className="ml-3"
                onClick={() => {
                  setBanner(null)
                  void invalidate()
                }}
              >
                {t('listening.preview.reload')}
              </Button>
            ) : null}
          </InlineAlert>
        </div>
      ) : null}
      {status === 'failed' && syncFailure ? (
        <div className="mx-7 mt-5">
          <InlineAlert>
            <span>{t('listening.preview.failed')}</span>
            <Button variant="secondary" size="sm" className="ml-3" onClick={() => void flush()}>
              {t('listening.preview.retry')}
            </Button>
          </InlineAlert>
        </div>
      ) : null}

      {viewClips.map(({ draft, audio, state }, index) => {
        const mine = clipIssues(index)
        const code = draft.clipCode
        const blockedReason = mine.length > 0 ? t('listening.audio.blockedIssues', { count: mine.length }) : status === 'dirty' || status === 'saving' ? t('listening.audio.blockedSaving') : null
        const error = audioErrors[code]
        return (
          <ClipCard
            key={code || index}
            index={index}
            total={drafts.length}
            draft={draft}
            audio={audio}
            audioState={state}
            generating={generating.has(code) || audio.state === 'generating'}
            locked={generating.has(code) || audio.state === 'generating'}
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
            onReprocess={() => reprocess.mutate(index)}
            onGenerate={() => void generate(index)}
            onAudioError={() => void qc.invalidateQueries({ queryKey: listeningKeys.job(job.jobId) })}
          />
        )
      })}
      <div className="h-6" />
      <SaveBar block={block} sync={status} saving={save.isPending} onSave={() => save.mutate()} />
      <ConfirmDialog
        open={deleteIndex !== null}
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

