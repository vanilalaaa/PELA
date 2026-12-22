import type { WritingField, WritingIssue } from '@pela/domain'

/**
 * Cảnh báo của job nhập Writing KHÔNG chặn lưu (openapi `WritingImportJob.warnings`, PR #45): trùng trong tệp (theo thẻ) và cảnh
 * báo cả tệp (`itemIndex = null`). Mọi mã khác là lỗi theo luật đề (BR-34) và chặn "Lưu vào kho".
 */
export const NON_BLOCKING_CODES = ['DUPLICATE_IN_FILE', 'DUPLICATE_CHECK_UNAVAILABLE', 'TOO_MANY_PROMPTS', 'PROMPT_TEXT_EMPTY'] as const
export type WritingWarningCode = (typeof NON_BLOCKING_CODES)[number]

export interface WritingWarning {
  /** null = cảnh báo của cả tệp. */
  itemIndex: number | null
  code: WritingWarningCode
}

export interface RawWarning {
  itemIndex?: number | null
  field?: string | null
  code: string
  message?: string | null
}

const FIELDS: readonly WritingField[] = ['text', 'scoringNote', 'minWords', 'maxWords', 'wordRange', 'topic', 'cefrLevel', 'questionType']
const isWarning = (code: string): code is WritingWarningCode => (NON_BLOCKING_CODES as readonly string[]).includes(code)

/**
 * Tách `warnings` của server thành lỗi chặn lưu (theo thẻ, gắn vào trường; trường lạ thành `text`) và cảnh báo không chặn. Lỗi cả
 * tệp mà không phải cảnh báo đã biết thì bỏ (job lỗi cả tệp đi qua `error`).
 */
export function splitWritingWarnings(raw: readonly RawWarning[]): { issues: WritingIssue[]; warnings: WritingWarning[] } {
  const issues: WritingIssue[] = []
  const warnings: WritingWarning[] = []
  for (const w of raw) {
    const itemIndex = typeof w.itemIndex === 'number' ? w.itemIndex : null
    if (isWarning(w.code)) {
      // Trùng trong tệp chỉ có nghĩa theo thẻ; các cảnh báo còn lại là của cả tệp.
      warnings.push({ itemIndex: w.code === 'DUPLICATE_IN_FILE' ? itemIndex : null, code: w.code })
      continue
    }
    if (itemIndex === null) continue
    const field = (FIELDS as readonly string[]).includes(w.field ?? '') ? (w.field as WritingField) : 'text'
    issues.push({ itemIndex, field, code: w.code, message: w.message ?? undefined })
  }
  return { issues, warnings: dedupe(warnings) }
}

const dedupe = (list: WritingWarning[]): WritingWarning[] => list.filter((w, i) => list.findIndex((x) => x.code === w.code && x.itemIndex === w.itemIndex) === i)

/** Cảnh báo cả tệp (hiện ở đầu bản xem trước). */
export const fileWarnings = (warnings: readonly WritingWarning[]): WritingWarningCode[] => warnings.filter((w) => w.itemIndex === null).map((w) => w.code)

/** Thẻ có trùng với một thẻ khác trong cùng tệp. */
export const hasInFileDuplicate = (warnings: readonly WritingWarning[], itemIndex: number): boolean =>
  warnings.some((w) => w.itemIndex === itemIndex && w.code === 'DUPLICATE_IN_FILE')
