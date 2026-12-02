import { LISTENING_LIMITS } from '@pela/domain'

export type FileProblem = { kind: 'notCsv' } | { kind: 'empty' } | { kind: 'tooLarge'; maxMb: number }

const MB = 1024 * 1024

/** Kiểm tệp ở client trước khi gửi (UC-19 E3): đuôi `.csv` và dung lượng; server vẫn kiểm lại. */
export function validateImportFile(file: { name: string; size: number }, maxBytes: number = LISTENING_LIMITS.maxCsvBytes): FileProblem | null {
  if (!file.name.trim().toLowerCase().endsWith('.csv')) return { kind: 'notCsv' }
  if (file.size === 0) return { kind: 'empty' }
  if (file.size > maxBytes) return { kind: 'tooLarge', maxMb: Math.round((maxBytes / MB) * 10) / 10 }
  return null
}
