import type { TFunction } from 'i18next'
import type { ImportFailure } from '../application/importErrors'
import type { WritingFileProblem } from '../application/validateWritingFile'
import { WRITING_IMPORT_EXTENSIONS } from '../application/importFileTypes'

/** Danh sách đuôi tệp để ghi vào câu thông báo ("`.docx`, `.txt`, `.pdf`"). */
const FORMATS = WRITING_IMPORT_EXTENSIONS.join(', ')

/** Chữ hiển thị cho một lỗi của luồng nhập, lưu và sửa đề Writing (vi.json `writing.errors.*`). Lỗi của Listening rơi về `unknown`. */
export function writingFailureText(f: ImportFailure, t: TFunction): string {
  switch (f.kind) {
    case 'fileTooLarge':
      return f.maxMb === null ? t('writing.errors.fileTooLargeNoLimit') : t('writing.errors.fileTooLarge', { maxMb: f.maxMb })
    case 'unsupportedType':
      return t('writing.errors.unsupportedType', { formats: FORMATS })
    case 'itemInvalid':
      return t('writing.errors.itemInvalid', { count: new Set(f.issues.map((i) => i.itemIndex)).size })
    case 'fileEmpty':
    case 'notEditable':
    case 'noItems':
    case 'notFound':
    case 'rateLimited':
    case 'conflict':
    case 'forbidden':
    case 'network':
    case 'server':
    case 'embeddingUnavailable':
    case 'itemRetired':
    case 'previewChanged':
    case 'sourceDeleted':
    case 'notReprocessable':
    case 'notCancellable':
    case 'objectPathInvalid':
      return t(`writing.errors.${f.kind}`)
    default:
      return t('writing.errors.unknown')
  }
}

export function writingFileProblemText(p: WritingFileProblem, t: TFunction): string {
  switch (p.kind) {
    case 'unsupported':
      return t('writing.errors.unsupportedType', { formats: FORMATS })
    case 'empty':
      return t('writing.errors.fileEmpty')
    case 'tooLarge':
      return t('writing.errors.fileTooLarge', { maxMb: p.maxMb })
  }
}
