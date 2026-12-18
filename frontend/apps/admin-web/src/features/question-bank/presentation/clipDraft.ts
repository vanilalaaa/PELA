import { speakersOf, type ListeningClipDraft, type ListeningLineDraft, type ListeningQuestionDraft } from '@pela/domain'

/** Chỉnh sửa thuần trên bản nháp bài nghe (xem trước): luôn trả bản mới, không đổi bản cũ. */

/** Neo (id DOM) của một ô theo (bài nghe, cột CSV, dòng CSV) để bấm lỗi cuộn tới đúng ô. */
export const anchorId = (clipIndex: number, column: string, row: number | null) => `clip-${clipIndex}-${column}-${row ?? 'x'}`
export const cardId = (clipIndex: number) => `clip-card-${clipIndex}`

/** Bỏ giọng của người nói không còn xuất hiện trong lời thoại. */
export function pruneVoices(draft: ListeningClipDraft): ListeningClipDraft {
  const speakers = new Set(speakersOf(draft))
  return { ...draft, voices: Object.fromEntries(Object.entries(draft.voices).filter(([s]) => speakers.has(s))) }
}

export const emptyLine = (speaker = ''): ListeningLineDraft => ({ row: null, speaker, en: '', vi: '' })

export const emptyQuestion = (): ListeningQuestionDraft => ({ row: null, type: 'choose_heard', text: '', options: ['', '', '', ''], answer: '', explanation: '', evidenceLine: null })

export const setLine = (d: ListeningClipDraft, i: number, patch: Partial<ListeningLineDraft>): ListeningClipDraft =>
  pruneVoices({ ...d, lines: d.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)) })

export const addLine = (d: ListeningClipDraft): ListeningClipDraft => ({ ...d, lines: [...d.lines, emptyLine(d.lines.at(-1)?.speaker ?? '')] })

/** Câu căn cứ trỏ theo chỉ số dòng: xoá đúng dòng đó thì bỏ căn cứ, xoá dòng phía trên thì lùi một. */
const evidenceAfterRemove = (evidence: number | null | undefined, removed: number): number | null =>
  evidence == null || evidence === removed ? null : evidence > removed ? evidence - 1 : evidence

export const removeLine = (d: ListeningClipDraft, i: number): ListeningClipDraft =>
  pruneVoices({
    ...d,
    lines: d.lines.filter((_, k) => k !== i),
    questions: d.questions.map((q) => ({ ...q, evidenceLine: evidenceAfterRemove(q.evidenceLine, i) })),
  })

export const setVoice = (d: ListeningClipDraft, speaker: string, voice: string): ListeningClipDraft => ({ ...d, voices: { ...d.voices, [speaker]: voice } })

export const setQuestion = (d: ListeningClipDraft, i: number, patch: Partial<ListeningQuestionDraft>): ListeningClipDraft => ({
  ...d,
  questions: d.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)),
})

export const setOption = (d: ListeningClipDraft, qi: number, oi: number, value: string): ListeningClipDraft =>
  setQuestion(d, qi, { options: d.questions[qi]!.options.map((o, k) => (k === oi ? value : o)) })

export const addQuestion = (d: ListeningClipDraft): ListeningClipDraft => ({ ...d, questions: [...d.questions, emptyQuestion()] })

export const removeQuestion = (d: ListeningClipDraft, i: number): ListeningClipDraft => ({ ...d, questions: d.questions.filter((_, k) => k !== i) })
