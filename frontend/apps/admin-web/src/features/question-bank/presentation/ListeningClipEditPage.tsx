import { ArrowLeft } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { speakersOf, validateListeningClip, type ListeningClipDraft } from '@pela/domain'
import { useUseCases } from '@/app/useCases'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { Button } from '@/core/ui/button'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { ErrorState } from '@/core/ui/error-state'
import { InlineAlert } from '@/core/ui/inline-alert'
import { LoadingButton } from '@/core/ui/loading-button'
import { notify } from '@/core/ui/notify'
import { PageHeader } from '@/core/ui/page-header'
import { Skeleton } from '@/core/ui/skeleton'
import { UnsavedChangesGuard } from '@/core/ui/unsaved-changes-guard'
import { mapImportError, needsReload, type ImportFailure } from '../application/importErrors'
import type { AnswerKey, AudioState, ClipAudio, ClipAudioPreview, ListeningOptions, SavedClip } from '../application/types'
import { ClipCard } from './ClipCard'
import { ClipChangedDialog } from './ClipChangedDialog'
import { ImportIssuesPanel } from './ImportIssuesPanel'
import { audioFailureText, failureText } from './listeningErrorText'
import { listeningKeys, useInvalidateListening, useListeningOptions } from './useListeningData'

const toDraft = (clip: SavedClip): ListeningClipDraft => ({
  clipCode: clip.clipId,
  row: null,
  title: clip.title,
  topic: clip.topic,
  cefrLevel: clip.cefrLevel,
  voices: { ...clip.voices },
  lines: clip.lines.map((l) => ({ ...l })),
  questions: clip.questions.map((q) => ({ row: null, type: q.type, text: q.text, options: [...q.options], answer: q.answer, explanation: q.explanation, evidenceLine: q.evidenceLine ?? null })),
})

/**
 * Nội dung bài để biết server đã có bản khác bản form đang dựng (GAP-130): không tính `audioUrl`
 * (URL ký tạm, đổi mỗi lần tải) và `orderIndex` (đổi khi sắp xếp bài khác, form không dùng).
 */
const contentKey = (c: SavedClip) => JSON.stringify([toDraft(c), c.questions.map((q) => q.questionId), c.status, c.hasAudio, c.durationSec])

/** Phần của bản nháp quyết định audio: cấp (giọng đọc theo cấp), người nói, tiếng Anh và giọng (đổi thì phải tạo lại audio, BR-37). */
const audioKey = (d: ListeningClipDraft) =>
  JSON.stringify([d.cefrLevel.trim().toUpperCase(), d.lines.map((l) => [l.speaker.trim(), l.en.trim()]), speakersOf(d).map((s) => [s, (d.voices[s] ?? '').trim()])])

/** Sửa bài nghe đã lưu: `/question-bank/listening/:itemId` (UC-19 A1). Dùng lại thẻ bài nghe của màn xem trước. */
export function ListeningClipEditPage() {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const { itemId = '' } = useParams()
  const options = useListeningOptions()
  const [version, setVersion] = useState(0)
  /** Báo ở lần dựng lại form sau khi tự tải lại vì 409 CLIP_MOVED; bỏ khi lưu xong. */
  const [movedNotice, setMovedNotice] = useState(false)
  const clip = useQuery({ queryKey: listeningKeys.clip(itemId), queryFn: () => listening.import.getClip(itemId), retry: false })
  useDocumentTitle(t('listening.edit.title'))

  if (clip.isError) {
    return (
      <>
        <PageHeader title={t('listening.edit.title')} />
        <div className="px-7 py-6">
          <ErrorState title={t('listening.edit.loadFailed')} description={failureText(mapImportError(clip.error), t)} onRetry={() => void clip.refetch()} retrying={clip.isFetching} />
        </div>
      </>
    )
  }
  if (!clip.data) {
    return (
      <>
        <PageHeader title={t('listening.edit.title')} />
        <div className="flex flex-col gap-3 px-7 py-6" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </>
    )
  }
  return (
    <EditForm
      key={`${clip.data.clipId}-${version}`}
      clip={clip.data}
      options={options}
      movedNotice={movedNotice}
      onSaved={() => {
        setMovedNotice(false)
        setVersion((v) => v + 1)
      }}
      onMoved={async () => {
        // Admin khác vừa chuyển bài sang nhóm khác: tải lại bài và dựng lại form theo bản mới (phần đang sửa dở bỏ đi).
        await clip.refetch()
        setMovedNotice(true)
        setVersion((v) => v + 1)
      }}
    />
  )
}

interface Token extends ClipAudioPreview {
  key: string
}

function EditForm({ clip, options, movedNotice, onSaved, onMoved }: { clip: SavedClip; options: ListeningOptions; movedNotice: boolean; onSaved: () => void; onMoved: () => Promise<void> }) {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const qc = useQueryClient()
  const invalidate = useInvalidateListening()
  /**
   * Bản bài mà form được dựng, chụp cùng lúc với `draft`: mọi phép so (đã sửa gì, đổi topic/level, cần tạo lại audio)
   * đều so với bản này. Không so với `clip` vì query tải lại (có mạng trở lại, URL audio hết hạn, nút Tải lại)
   * có thể trả bản mới hơn, khi đó ô chưa sửa sẽ bị coi là đã đổi và PATCH gửi ngược giá trị cũ (GAP-130).
   */
  const [origin, setOrigin] = useState(clip)
  const retired = origin.status === 'retired'
  const base = useMemo(() => toDraft(origin), [origin])
  const [draft, setDraft] = useState(base)
  const [token, setToken] = useState<Token | null>(null)
  const [generating, setGenerating] = useState(false)
  const [audioError, setAudioError] = useState<ImportFailure | null>(null)
  const [banner, setBanner] = useState<ImportFailure | null>(null)
  const [retireOpen, setRetireOpen] = useState(false)
  /**
   * Nội dung bản server mà Admin đã biết: bản dựng form, hoặc bản Admin chọn "Vẫn lưu đè". Lưu và tạo audio chỉ đi thẳng khi
   * bản mới nhất trên server vẫn là bản này; khác thì hỏi trước (GAP-130).
   */
  const [knownKey, setKnownKey] = useState(() => contentKey(clip))
  /** `version` (API-93) của bản Admin đã biết, gửi ở `baseVersion`: server chặn nốt lần lưu chen vào sau lần đọc lại. */
  const [knownVersion, setKnownVersion] = useState(clip.version)
  const [checking, setChecking] = useState(false)
  const [conflict, setConflict] = useState<{ latest: SavedClip; then: 'save' | 'generate' } | null>(null)

  const dirty = JSON.stringify(draft) !== JSON.stringify(base)
  /** Bản trong cache khác bản dựng form (chỉ dùng để dựng lại khi chưa sửa gì và chọn URL audio). */
  const stale = contentKey(clip) !== contentKey(origin)
  /** Câu báo trên trang: bản trong cache khác bản Admin đã biết. */
  const changedElsewhere = contentKey(clip) !== knownKey
  const rebuild = (next: SavedClip = clip) => {
    setOrigin(next)
    setDraft(toDraft(next))
    setKnownKey(contentKey(next))
    setKnownVersion(next.version)
    setToken(null)
    setAudioError(null)
    setBanner(null)
  }
  // Server có bản khác mà form chưa sửa gì: dựng lại theo bản mới. Đang sửa dở thì giữ nguyên, báo và cho tải lại.
  if (stale && !dirty) rebuild()

  /**
   * Tải bản mới nhất ngay trước khi lưu hoặc tạo audio. Còn đúng bản Admin đã biết thì trả `true`; khác thì mở hộp thoại hỏi.
   * Không tải được thì vẫn tiếp tục: lời gọi chính sẽ báo lỗi của nó. Hai người lưu gần như cùng lúc vẫn lọt (cần API-93).
   */
  const ensureLatest = async (then: 'save' | 'generate'): Promise<boolean> => {
    setChecking(true)
    try {
      const latest = await qc.fetchQuery({ queryKey: listeningKeys.clip(clip.clipId), queryFn: () => listening.import.getClip(clip.clipId), staleTime: 0 })
      if (contentKey(latest) === knownKey) return true
      setConflict({ latest, then })
      return false
    } catch {
      return true
    } finally {
      setChecking(false)
    }
  }

  const rules = useMemo(() => ({ maxTranscriptChars: options.limits.maxTranscriptChars, maxSpeakers: options.limits.maxSpeakers, voices: options.voices }), [options])
  const issues = useMemo(() => validateListeningClip(draft, rules, 0), [draft, rules])
  const key = audioKey(draft)
  const changedAudio = key !== audioKey(base)
  const topic = draft.topic.trim()
  const level = draft.cefrLevel.trim().toUpperCase()
  const levelChanged = level !== base.cefrLevel
  const groupChanged = topic !== base.topic || levelChanged

  let state: AudioState
  // URL ký tạm lấy theo lần tải mới nhất khi nội dung không đổi (URL cũ có thể đã hết hạn)
  const audioUrl = stale ? origin.audioUrl : clip.audioUrl
  let audio: ClipAudio = { state: 'none', durationSec: origin.durationSec, audioUrl, fingerprint: null, error: null }
  if (generating) state = 'generating'
  else if (token && token.key === key) {
    state = 'ready'
    audio = { ...audio, audioUrl: token.audioUrl, durationSec: token.durationSec }
  } else if (!origin.hasAudio) state = token ? 'stale' : 'none'
  else state = changedAudio ? 'stale' : 'ready'
  audio = { ...audio, state, audioUrl: state === 'ready' ? audio.audioUrl : null }

  const canSave = !retired && dirty && issues.length === 0 && state === 'ready'
  const reason = retired ? t('listening.edit.retiredNote') : !dirty ? t('listening.edit.nothingChanged') : issues.length > 0 ? t('listening.audio.blockedIssues', { count: issues.length }) : state !== 'ready' ? t('listening.edit.needAudio') : ''

  const generate = async () => {
    if (await ensureLatest('generate')) await runGenerate()
  }

  const runGenerate = async () => {
    setGenerating(true)
    setAudioError(null)
    try {
      const out = await listening.import.previewClipAudio(clip.clipId, draft.voices, draft.lines, levelChanged ? level : undefined)
      setToken({ ...out, key })
    } catch (error) {
      setAudioError(mapImportError(error))
    } finally {
      setGenerating(false)
    }
  }

  const save = useMutation({
    /** `baseVersion` truyền vào lúc gọi: sau "Vẫn lưu đè" là `version` của bản vừa đọc, chưa kịp có trong state của lần render này. */
    mutationFn: (baseVersion: string | null) =>
      listening.import.updateClip(clip.clipId, {
        title: draft.title,
        ...(topic !== base.topic ? { topic } : {}),
        ...(levelChanged ? { cefrLevel: level } : {}),
        voices: draft.voices,
        lines: draft.lines,
        questions: draft.questions.map((q, i) => ({ questionId: origin.questions[i]!.questionId, text: q.text, options: q.options, answer: q.answer as AnswerKey, explanation: q.explanation, evidenceLine: q.evidenceLine ?? null })),
        // Có token khớp bản nháp thì luôn gửi (backend bỏ qua khi audio không đổi): sau "Vẫn lưu đè", audio trên server có thể
        // đã khác bản dựng form, nên so với bản đó không đủ để biết server có cần token hay không.
        audioToken: token && token.key === key ? token.audioToken : undefined,
        ...(baseVersion ? { baseVersion } : {}),
      }),
    onSuccess: (saved) => {
      notify.success(groupChanged ? t('listening.edit.savedMoved', { topic: saved.topic, level: saved.cefrLevel }) : t('listening.edit.saved'))
      // Dựng lại form theo bản server vừa trả về, không theo bản trước khi lưu còn trong cache trong lúc chờ tải lại
      qc.setQueryData(listeningKeys.clip(clip.clipId), saved)
      void invalidate()
      onSaved()
    },
    onError: (error) => {
      const f = mapImportError(error)
      if (f.kind === 'clipChanged') {
        // Bài đổi sau lần đọc lại (API-93): đọc bản mới nhất rồi hỏi như lúc bấm Lưu; không đọc được thì báo kèm Tải lại
        void qc
          .fetchQuery({ queryKey: listeningKeys.clip(clip.clipId), queryFn: () => listening.import.getClip(clip.clipId), staleTime: 0 })
          .then((latest) => setConflict({ latest, then: 'save' }))
          .catch(() => setBanner(f))
        return
      }
      if (f.kind === 'clipMoved') {
        void invalidate()
        void onMoved()
        return
      }
      if (f.kind === 'regenerationRequired') setToken(null)
      setBanner(f)
    },
  })

  const retire = useMutation({
    mutationFn: () => listening.import.retireClip(clip.clipId),
    onSuccess: (retired) => {
      setRetireOpen(false)
      notify.success(t('listening.list.retired'))
      qc.setQueryData(listeningKeys.clip(clip.clipId), retired)
      void invalidate()
      onSaved()
    },
    onError: (error) => {
      setRetireOpen(false)
      setBanner(mapImportError(error))
    },
  })

  return (
    <>
      <UnsavedChangesGuard dirty={dirty && !retired} />
      <PageHeader
        title={retired ? t('listening.edit.view') : t('listening.edit.title')}
        description={`${origin.topic} · ${origin.cefrLevel}`}
        actions={
          <>
            <Button asChild variant="ghost">
              <Link to="/question-bank?tab=listening">
                <ArrowLeft aria-hidden="true" size={18} weight="bold" />
                {t('listening.edit.back')}
              </Link>
            </Button>
            {!retired ? (
              <Button variant="destructive-soft" onClick={() => setRetireOpen(true)}>
                {t('listening.list.retire')}
              </Button>
            ) : null}
          </>
        }
      />
      {retired ? (
        <div className="mx-7 mt-5">
          <InlineAlert tone="info">{t('listening.edit.retiredNote')}</InlineAlert>
        </div>
      ) : null}
      {!retired && !origin.hasAudio ? (
        <div className="mx-7 mt-5">
          <InlineAlert tone="info">{t('listening.edit.noAudioNote')}</InlineAlert>
        </div>
      ) : null}
      {movedNotice ? (
        <div className="mx-7 mt-5">
          <InlineAlert tone="info">{t('listening.edit.movedReloaded')}</InlineAlert>
        </div>
      ) : null}
      {changedElsewhere ? (
        <div className="mx-7 mt-5">
          <InlineAlert tone="info">
            <span>{t('listening.edit.changedElsewhere', { topic: clip.topic, level: clip.cefrLevel })}</span>
            <Button variant="secondary" size="sm" className="ml-3" onClick={() => rebuild()}>
              {t('listening.edit.reload')}
            </Button>
          </InlineAlert>
        </div>
      ) : null}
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
                  void qc.invalidateQueries({ queryKey: listeningKeys.clip(clip.clipId) })
                }}
              >
                {t('listening.preview.reload')}
              </Button>
            ) : null}
          </InlineAlert>
        </div>
      ) : null}
      <ClipCard
        variant="saved"
        index={0}
        total={1}
        draft={draft}
        audio={audio}
        audioState={state}
        generating={generating}
        locked={generating || retired}
        issues={issues}
        voices={options.voices}
        topics={options.topics}
        metaNote={!retired && levelChanged ? <InlineAlert tone="info">{t('listening.edit.levelWarning')}</InlineAlert> : null}
        audioBlockedReason={retired ? t('listening.edit.retiredNote') : issues.length > 0 ? t('listening.audio.blockedIssues', { count: issues.length }) : null}
        audioError={audioError ? audioFailureText(audioError, t) : null}
        onChange={setDraft}
        onDelete={() => undefined}
        onReprocess={() => undefined}
        onGenerate={() => void generate()}
        onAudioError={() => void qc.invalidateQueries({ queryKey: listeningKeys.clip(clip.clipId) })}
      />
      <div className="h-6" />
      <div className="sticky bottom-0 z-20 flex items-center justify-end gap-4 border-t border-gray-200 bg-white px-7 py-3">
        {reason ? <p className="text-caption font-bold text-gray-500">{reason}</p> : null}
        <LoadingButton
          loading={save.isPending || checking}
          loadingLabel={t('listening.edit.saving')}
          disabled={!canSave}
          onClick={async () => {
            if (await ensureLatest('save')) save.mutate(knownVersion)
          }}
        >
          {t('listening.edit.save')}
        </LoadingButton>
      </div>
      <ClipChangedDialog
        open={conflict !== null}
        onCancel={() => setConflict(null)}
        onReload={() => {
          if (conflict) rebuild(conflict.latest)
          setConflict(null)
        }}
        onOverwrite={() => {
          if (!conflict) return
          // Admin đã thấy bản mới và chọn lưu đè: coi bản đó là bản đã biết rồi làm tiếp việc đang dở
          setKnownKey(contentKey(conflict.latest))
          setKnownVersion(conflict.latest.version)
          setConflict(null)
          if (conflict.then === 'save') save.mutate(conflict.latest.version)
          else void runGenerate()
        }}
      />
      <ConfirmDialog
        open={retireOpen}
        onOpenChange={setRetireOpen}
        title={t('listening.list.retireTitle')}
        description={t('listening.list.retireBody')}
        confirmLabel={t('listening.list.retire')}
        pendingLabel={t('listening.list.retirePending')}
        destructive
        pending={retire.isPending}
        onConfirm={() => retire.mutate()}
      />
    </>
  )
}
