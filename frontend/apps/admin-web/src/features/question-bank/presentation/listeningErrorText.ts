import type { TFunction } from 'i18next'
import type { ImportFailure } from '../application/importErrors'
import type { FileProblem } from '../application/validateImportFile'

/** Chữ hiển thị cho một lỗi của luồng nhập/tạo audio/lưu/sửa bài nghe (vi.json `listening.errors.*`). */
export function failureText(f: ImportFailure, t: TFunction): string {
  switch (f.kind) {
    case 'fileTooLarge':
      return f.maxMb === null ? t('listening.errors.fileTooLargeNoLimit') : t('listening.errors.fileTooLarge', { maxMb: f.maxMb })
    case 'audioOutOfDate':
      return t('listening.errors.audioOutOfDate', { count: f.clipIndexes.length })
    case 'voiceRequired':
      return f.speaker ? t('listening.errors.voiceRequired', { speaker: f.speaker }) : t('listening.errors.voiceRequiredAny')
    default:
      return t(`listening.errors.${f.kind}`)
  }
}

export function fileProblemText(p: FileProblem, t: TFunction): string {
  switch (p.kind) {
    case 'notCsv':
      return t('listening.errors.unsupportedType')
    case 'empty':
      return t('listening.errors.fileEmpty')
    case 'tooLarge':
      return t('listening.errors.fileTooLarge', { maxMb: p.maxMb })
  }
}

/**
 * Lỗi khi tạo audio: 429, hết lượt trong ngày, bị bộ lọc chặn, thiếu giọng, bài còn lỗi và mất mạng có câu riêng; còn lại là
 * "Tạo audio thất bại. Vui lòng thử lại.".
 */
export function audioFailureText(f: ImportFailure, t: TFunction): string {
  switch (f.kind) {
    case 'rateLimited':
    case 'ttsQuotaExhausted':
    case 'ttsBlocked':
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
