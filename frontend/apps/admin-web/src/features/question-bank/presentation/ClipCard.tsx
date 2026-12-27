import { Plus, Trash } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LISTENING_CEFR_LEVELS, LISTENING_QUESTION_TYPES, ANSWER_KEYS, speakersOf, type ImportIssue, type ListeningClipDraft } from '@pela/domain'
import { Button } from '@/core/ui/button'
import { Input } from '@/core/ui/input'
import { cn } from '@/core/ui/lib/cn'
import type { AudioState, ClipAudio } from '../application/types'
import { AudioPanel } from './AudioPanel'
import { fieldLabel as label, selectClass } from './fieldStyles'
import { addLine, addQuestion, anchorId, cardId, removeLine, removeQuestion, setLine, setOption, setQuestion, setVoice } from './clipDraft'

/** Id ô nội dung câu hỏi: theo dòng CSV khi có (để bấm lỗi tới đúng ô), không thì theo số thứ tự câu. */
const questionTextId = (index: number, qi: number, row: number | null) => (row === null ? `clip-${index}-q${qi}-text` : anchorId(index, 'text_en', row))

export interface ClipCardProps {
  /** `saved`: bài nghe đã lưu: không có Xóa/Xử lý lại, không thêm/bớt câu hỏi; đổi được topic và level (API-40). */
  variant?: 'job' | 'saved'
  /** Nút ở đầu thẻ (vd. Ngừng sử dụng) khi `variant = saved`. */
  headerActions?: ReactNode
  /** Ghi chú dưới hàng tiêu đề, topic, level (vd. cảnh báo đổi level phải tạo lại audio); gắn vào ô level qua `aria-describedby`. */
  metaNote?: ReactNode
  index: number
  total: number
  draft: ListeningClipDraft
  audio: ClipAudio
  audioState: AudioState
  generating: boolean
  /** Khóa mọi ô nhập của bài này (đang tạo audio). */
  locked: boolean
  issues: readonly ImportIssue[]
  voices: readonly string[]
  topics: readonly string[]
  audioBlockedReason: string | null
  audioError: string | null
  onChange: (next: ListeningClipDraft) => void
  onDelete: () => void
  /** Không truyền thì không có nút "Xử lý lại" (chế độ API: không có trong thiết kế). */
  onReprocess?: () => void
  onGenerate: () => void
  onAudioError: () => void
}

/** Thẻ một bài nghe ở bản xem trước: tiêu đề, topic, level, lời thoại, giọng từng người nói, câu hỏi và audio (UC-19 bước 2–4). */
export function ClipCard(p: ClipCardProps) {
  const { t } = useTranslation()
  const { index, draft } = p
  const saved = p.variant === 'saved'
  const speakers = speakersOf(draft)
  const invalid = (column: string, row: number | null) => p.issues.some((i) => i.column === column && i.row === row)
  const firstRow = (speaker: string) => draft.lines.find((l) => l.speaker.trim() === speaker)?.row ?? null
  const set = p.onChange

  return (
    <article id={cardId(index)} tabIndex={-1} className={cn('mx-7 mt-5 rounded-2xl border bg-white p-5 outline-none', p.issues.length > 0 ? 'border-coral-500' : 'border-gray-200')}>
      <header className="flex items-center gap-3">
        <h2 className="font-display text-heading font-bold text-gray-900">{saved ? draft.title : t('listening.clip.heading', { n: index + 1, code: draft.clipCode })}</h2>
        <div className="ml-auto flex items-center gap-2">
          {saved ? p.headerActions : null}
          {saved || !p.onReprocess ? null : <Button variant="ghost" size="sm" aria-label={t('listening.clip.reprocessAria', { n: index + 1 })} disabled={p.locked} onClick={p.onReprocess}>
            {t('listening.clip.reprocess')}
          </Button>}
          {saved ? null : <Button variant="destructive-soft" size="sm" aria-label={t('listening.clip.deleteAria', { n: index + 1 })} disabled={p.locked || p.total <= 1} title={p.total <= 1 ? t('listening.clip.onlyOne') : undefined} onClick={p.onDelete}>
            <Trash aria-hidden="true" size={16} weight="bold" />
            {t('listening.clip.delete')}
          </Button>}
        </div>
      </header>

      <fieldset disabled={p.locked} className="m-0 mt-4 flex min-w-0 flex-col gap-5 border-0 p-0">
        <div className="grid grid-cols-3 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={anchorId(index, 'title', draft.row)} className={label}>{t('listening.clip.title')}</label>
            <Input id={anchorId(index, 'title', draft.row)} value={draft.title} invalid={invalid('title', draft.row)} onChange={(e) => set({ ...draft, title: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={anchorId(index, 'topic', draft.row)} className={label}>{t('listening.clip.topic')}</label>
            <Input id={anchorId(index, 'topic', draft.row)} list={`topics-${index}`} value={draft.topic} invalid={invalid('topic', draft.row)} onChange={(e) => set({ ...draft, topic: e.target.value })} />
            <datalist id={`topics-${index}`}>
              {p.topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </datalist>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={anchorId(index, 'cefr_level', draft.row)} className={label}>{t('listening.clip.level')}</label>
            <select id={anchorId(index, 'cefr_level', draft.row)} aria-describedby={p.metaNote ? `meta-note-${index}` : undefined} className={selectClass} aria-invalid={invalid('cefr_level', draft.row) || undefined} value={draft.cefrLevel} onChange={(e) => set({ ...draft, cefrLevel: e.target.value })}>
              {!(LISTENING_CEFR_LEVELS as readonly string[]).includes(draft.cefrLevel) ? <option value={draft.cefrLevel}>{draft.cefrLevel}</option> : null}
              {LISTENING_CEFR_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {p.metaNote ? (
            <div id={`meta-note-${index}`} className="col-span-3 -mt-2">
              {p.metaNote}
            </div>
          ) : null}
        </div>

        <section aria-label={t('listening.clip.transcript')} className="flex flex-col gap-2">
          <h3 className="font-extrabold text-gray-900">{t('listening.clip.transcript')}</h3>
          <div className="grid grid-cols-[6rem_1fr_1fr_2.5rem] gap-2 text-caption font-extrabold text-gray-500">
            <span>{t('listening.clip.speaker')}</span>
            <span>{t('listening.clip.en')}</span>
            <span>{t('listening.clip.vi')}</span>
            <span />
          </div>
          {draft.lines.map((line, li) => (
            <div key={li} className="grid grid-cols-[6rem_1fr_1fr_2.5rem] items-start gap-2">
              <Input id={anchorId(index, 'speaker', line.row)} aria-label={`${t('listening.clip.speaker')} ${li + 1}`} value={line.speaker} invalid={invalid('speaker', line.row)} onChange={(e) => set(setLine(draft, li, { speaker: e.target.value }))} />
              <Input id={anchorId(index, 'text_en', line.row)} aria-label={`${t('listening.clip.en')} ${li + 1}`} value={line.en} invalid={invalid('text_en', line.row)} onChange={(e) => set(setLine(draft, li, { en: e.target.value }))} />
              <Input id={anchorId(index, 'text_vi', line.row)} aria-label={`${t('listening.clip.vi')} ${li + 1}`} value={line.vi} invalid={invalid('text_vi', line.row)} onChange={(e) => set(setLine(draft, li, { vi: e.target.value }))} />
              <button type="button" aria-label={t('listening.clip.removeLine', { n: li + 1 })} className="flex size-10 cursor-pointer items-center justify-center self-center rounded-full text-gray-500 hover:bg-coral-100 hover:text-coral-700" onClick={() => set(removeLine(draft, li))}>
                <Trash aria-hidden="true" size={18} weight="bold" />
              </button>
            </div>
          ))}
          <Button variant="soft" size="sm" className="w-fit" onClick={() => set(addLine(draft))}>
            <Plus aria-hidden="true" size={16} weight="bold" />
            {t('listening.clip.addLine')}
          </Button>
        </section>

        <section aria-label={t('listening.clip.voices')} className="flex flex-col gap-2">
          <h3 className="font-extrabold text-gray-900">{t('listening.clip.voices')}</h3>
          <div className="grid grid-cols-2 gap-4">
            {speakers.map((speaker) => (
              <div key={speaker} className="flex flex-col gap-1.5">
                <label htmlFor={anchorId(index, 'voice', firstRow(speaker))} className={label}>{t('listening.clip.voiceOf', { speaker })}</label>
                {p.voices.length > 0 ? (
                  <select id={anchorId(index, 'voice', firstRow(speaker))} className={selectClass} aria-invalid={invalid('voice', firstRow(speaker)) || undefined} value={draft.voices[speaker] ?? ''} onChange={(e) => set(setVoice(draft, speaker, e.target.value))}>
                    <option value="">{t('listening.clip.chooseVoice')}</option>
                    {draft.voices[speaker] && !p.voices.includes(draft.voices[speaker]!) ? <option value={draft.voices[speaker]}>{draft.voices[speaker]}</option> : null}
                    {p.voices.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input id={anchorId(index, 'voice', firstRow(speaker))} value={draft.voices[speaker] ?? ''} invalid={invalid('voice', firstRow(speaker))} onChange={(e) => set(setVoice(draft, speaker, e.target.value))} />
                )}
              </div>
            ))}
          </div>
        </section>

        <section aria-label={t('listening.clip.questions')} className="flex flex-col gap-4">
          <h3 className="font-extrabold text-gray-900">{t('listening.clip.questions')}</h3>
          {draft.questions.map((q, qi) => (
            <div key={qi} className="flex flex-col gap-3 rounded-2xl bg-gray-100 p-4">
              <div className="flex items-center gap-3">
                <h4 className="font-extrabold text-gray-900">{t('listening.clip.questionN', { n: qi + 1 })}</h4>
                <select aria-label={`${t('listening.clip.type')} ${qi + 1}`} id={anchorId(index, 'question_type', q.row)} className={cn(selectClass, 'ml-auto w-64')} aria-invalid={invalid('question_type', q.row) || undefined} value={q.type} onChange={(e) => set(setQuestion(draft, qi, { type: e.target.value }))}>
                  {!(LISTENING_QUESTION_TYPES as readonly string[]).includes(q.type) ? <option value={q.type}>{q.type}</option> : null}
                  {LISTENING_QUESTION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(`listening.clip.types.${type}`)}
                    </option>
                  ))}
                </select>
                {saved ? null : <button type="button" aria-label={t('listening.clip.removeQuestion', { n: qi + 1 })} className="flex size-10 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:bg-coral-100 hover:text-coral-700" onClick={() => set(removeQuestion(draft, qi))}>
                  <Trash aria-hidden="true" size={18} weight="bold" />
                </button>}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={questionTextId(index, qi, q.row)} className={label}>{t('listening.clip.questionLabel')}</label>
                <Input id={questionTextId(index, qi, q.row)} aria-label={`${t('listening.clip.text')} ${qi + 1}`} value={q.text} invalid={invalid('text_en', q.row)} onChange={(e) => set(setQuestion(draft, qi, { text: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {ANSWER_KEYS.map((key, oi) => (
                  <div key={key} className="flex items-center gap-2">
                    <input type="radio" name={`answer-${index}-${qi}`} aria-label={t('listening.clip.answerKey', { key })} checked={q.answer === key} onChange={() => set(setQuestion(draft, qi, { answer: key }))} className="size-5 cursor-pointer accent-blue-500" />
                    <Input id={oi === 0 ? anchorId(index, 'option_a', q.row) : undefined} aria-label={`${t('listening.clip.option', { key })} (${qi + 1})`} value={q.options[oi] ?? ''} invalid={invalid('option_a', q.row)} onChange={(e) => set(setOption(draft, qi, oi, e.target.value))} />
                  </div>
                ))}
              </div>
              {invalid('answer', q.row) ? (
                <p id={anchorId(index, 'answer', q.row)} tabIndex={-1} className="text-caption font-bold text-coral-700">
                  {t('listening.issues.code.ANSWER_INVALID')}
                </p>
              ) : null}
              <label htmlFor={anchorId(index, 'explanation', q.row ?? qi + 1000)} className={label}>{t('listening.clip.explanationLabel')}</label>
              <textarea
                id={anchorId(index, 'explanation', q.row ?? qi + 1000)}
                aria-label={`${t('listening.clip.explanation')} ${qi + 1}`}
                aria-invalid={invalid('explanation', q.row) || undefined}
                rows={2}
                value={q.explanation}
                onChange={(e) => set(setQuestion(draft, qi, { explanation: e.target.value }))}
                className="w-full rounded-input border-2 border-gray-200 bg-white px-4 py-3 font-semibold text-gray-900 outline-none focus:border-blue-500"
              />
              <label htmlFor={anchorId(index, 'evidence_line', q.row ?? qi + 1000)} className={label}>{t('listening.clip.evidenceLabel')}</label>
              <select
                id={anchorId(index, 'evidence_line', q.row ?? qi + 1000)}
                aria-label={`${t('listening.clip.evidenceLabel')} ${qi + 1}`}
                aria-invalid={invalid('evidence_line', q.row) || undefined}
                className={selectClass}
                value={q.evidenceLine ?? ''}
                onChange={(e) => set(setQuestion(draft, qi, { evidenceLine: e.target.value === '' ? null : Number(e.target.value) }))}
              >
                <option value="">{t('listening.clip.evidenceNone')}</option>
                {q.evidenceLine != null && !draft.lines[q.evidenceLine] ? <option value={q.evidenceLine}>{t('listening.clip.evidenceInvalid')}</option> : null}
                {draft.lines.map((line, li) => (
                  <option key={li} value={li}>
                    {t('listening.clip.evidenceOption', { n: li + 1, speaker: line.speaker, text: line.en })}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {saved ? null : (
            <Button variant="soft" size="sm" className="w-fit" onClick={() => set(addQuestion(draft))}>
              <Plus aria-hidden="true" size={16} weight="bold" />
              {t('listening.clip.addQuestion')}
            </Button>
          )}
        </section>
      </fieldset>

      <div className="mt-5">
        <AudioPanel index={index} audio={p.audio} state={p.audioState} generating={p.generating} blockedReason={p.audioBlockedReason} errorText={p.audioError} onGenerate={p.onGenerate} onAudioError={p.onAudioError} />
      </div>
    </article>
  )
}
