import { isWritingImportFileName } from './importFileTypes'

export type WritingFileProblem = { kind: 'unsupported' } | { kind: 'empty' } | { kind: 'tooLarge'; maxMb: number }

const MB = 1024 * 1024

/**
 * Kiểm tệp nhập đề Writing ở client trước khi tải lên (UC-19 E3): đuôi trong `WRITING_IMPORT_EXTENSIONS` và dung lượng.
 * `maxBytes = null` (chưa có API-30): bỏ kiểm dung lượng, server trả `FILE_TOO_LARGE`. Server vẫn kiểm lại.
 */
export function validateWritingFile(file: { name: string; size: number }, maxBytes: number | null): WritingFileProblem | null {
  if (!isWritingImportFileName(file.name.trim())) return { kind: 'unsupported' }
  if (file.size === 0) return { kind: 'empty' }
  if (maxBytes !== null && file.size > maxBytes) return { kind: 'tooLarge', maxMb: Math.round((maxBytes / MB) * 10) / 10 }
  return null
}
