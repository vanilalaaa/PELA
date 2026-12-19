import adminData from '@pela/fixtures/mock/writing-admin.json'
import sampleText from '@pela/fixtures/mock/writing-import.txt?raw'
import { WRITING_QUESTION_TYPES } from '@pela/domain'
import type { WritingItemDto } from '../pendingContracts'

/**
 * Mô phỏng bước trích đề của server: đọc dòng dạng `N. [Topic - loại] đề (~min-max words)` (tệp mẫu ở docs/content/writing).
 * Tệp .docx/.pdf mock không đọc được nội dung nên dùng tệp mẫu. Ghi chú chấm: thẻ thứ 4, 8, … lấy "từ tệp", còn lại AI đề xuất.
 */
const LINE = /^\s*\d+\.\s*\[([^\]-]+?)\s*-\s*(\w+)\]\s*(.+?)\s*\(~(\d+)-(\d+) words\)\s*$/

const LEVEL_IN_NAME = /(A1|A2|B1|B2|C1|C2)/i
const LEVEL_IN_TEXT = /Level\s+(A1|A2|B1|B2|C1|C2)/i

export function levelOf(fileName: string, text: string): string {
  return (LEVEL_IN_TEXT.exec(text)?.[1] ?? LEVEL_IN_NAME.exec(fileName)?.[1] ?? 'A1').toUpperCase()
}

export function parsePromptLines(text: string, cefrLevel: string): WritingItemDto[] {
  const out: WritingItemDto[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = LINE.exec(line)
    if (!m) continue
    const [, topic, questionType, body, lo, hi] = m as unknown as [string, string, string, string, string, string]
    const i = out.length
    const fromFile = i % 4 === 3
    const type = questionType.trim()
    out.push({
      text: body.trim(),
      scoringNote: fromFile ? adminData.fileNote : ((adminData.aiNotes as Record<string, string>)[type] ?? adminData.aiNotes.paragraph),
      noteSource: fromFile ? 'file' : 'ai',
      minWords: Number(lo),
      maxWords: Number(hi),
      topic: topic.trim(),
      cefrLevel,
      questionType: type,
      duplicates: [],
    })
  }
  return out
}

/** Trích đề từ tệp đã tải lên. Rỗng = không trích được đề nào (EXTRACTION_FAILED). */
export function extractItems(fileName: string, text: string | null): WritingItemDto[] {
  const source = text ?? sampleText
  return parsePromptLines(source, levelOf(fileName, source))
}

/** AI đề xuất lại ghi chú chấm theo loại bài (dùng khi "Xử lý lại"). */
export const aiNoteFor = (questionType: string): string =>
  (WRITING_QUESTION_TYPES as readonly string[]).includes(questionType) ? (adminData.aiNotes as Record<string, string>)[questionType]! : adminData.aiNotes.paragraph

/** Độ giống giữa hai đề theo tập từ (Jaccard); server thật dùng embedding, mock chỉ cần một số ổn định. */
export function similarity(a: string, b: string): number {
  const words = (s: string) => new Set(s.toLowerCase().match(/[a-z']+/g) ?? [])
  const x = words(a)
  const y = words(b)
  if (x.size === 0 || y.size === 0) return 0
  let common = 0
  for (const w of x) if (y.has(w)) common += 1
  return common / (x.size + y.size - common)
}
