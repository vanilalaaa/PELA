import { CircleNotch, SpeakerHigh } from '@phosphor-icons/react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@/core/format'
import { Badge } from '@/core/ui/badge'
import { LoadingButton } from '@/core/ui/loading-button'
import type { AudioState, ClipAudio } from '../application/types'

const TONE: Record<AudioState, 'neutral' | 'warning' | 'success' | 'danger'> = { none: 'neutral', generating: 'warning', ready: 'success', stale: 'warning', failed: 'danger' }

/**
 * Audio của một bài nghe (BR-37, AS-16): trạng thái, nghe thử, "Tạo audio" / "Tạo lại audio". Trạng thái do server quyết
 * (`audio.current`), không tự so dấu vân tay ở client. Nút tắt kèm lý do khi bài còn lỗi hoặc đang lưu.
 */
export function AudioPanel({
  index,
  audio,
  state,
  generating,
  blockedReason,
  errorText,
  onGenerate,
  onAudioError,
}: {
  index: number
  audio: ClipAudio
  /** Trạng thái hiển thị (đã gộp việc đang tạo và đánh dấu cần tạo lại). */
  state: AudioState
  generating: boolean
  blockedReason: string | null
  errorText: string | null
  onGenerate: () => void
  /** `<audio>` lỗi tải (URL ký hết hạn): lấy lại URL một lần, không báo lỗi. */
  onAudioError: () => void
}) {
  const { t } = useTranslation()
  const retried = useRef(false)
  const label = state === 'none' || state === 'failed' ? t('listening.audio.generate') : t('listening.audio.regenerate')
  const shown = generating ? 'generating' : state
  return (
    <section aria-label={t('listening.audio.label')} className="flex flex-col gap-3 rounded-2xl bg-gray-100 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <SpeakerHigh aria-hidden="true" size={22} weight="bold" className="text-blue-700" />
        <Badge tone={TONE[shown]} data-testid={`audio-state-${index}`}>
          {generating ? <CircleNotch aria-hidden="true" size={14} weight="bold" className="mr-1 animate-spin" /> : null}
          {t(`listening.audio.state.${shown}`, { duration: formatDuration(audio.durationSec) })}
        </Badge>
        <div className="ml-auto">
          <LoadingButton
            variant={state === 'none' || state === 'stale' || state === 'failed' ? 'primary' : 'secondary'}
            size="sm"
            loading={generating}
            loadingLabel={t('listening.audio.pending')}
            disabled={!!blockedReason && !generating}
            onClick={onGenerate}
          >
            {label}
          </LoadingButton>
        </div>
      </div>
      {state === 'ready' && audio.audioUrl && !generating ? (
        // eslint-disable-next-line jsx-a11y/media-has-caption -- audio giả lập/TTS, lời thoại đã hiện ở bảng bên trên
        <audio
          controls
          preload="none"
          src={audio.audioUrl}
          aria-label={t('listening.audio.listen', { n: index + 1 })}
          className="w-full"
          onError={() => {
            if (!retried.current) {
              retried.current = true
              onAudioError()
            }
          }}
        />
      ) : null}
      {state === 'ready' && !audio.audioUrl && !generating ? <p className="text-caption font-bold text-gray-500">{t('listening.audio.noPreview')}</p> : null}
      {blockedReason ? <p className="text-caption font-bold text-gray-500">{blockedReason}</p> : null}
      {errorText ? (
        <p role="alert" className="text-caption font-bold text-coral-700">
          {errorText}
        </p>
      ) : null}
    </section>
  )
}
