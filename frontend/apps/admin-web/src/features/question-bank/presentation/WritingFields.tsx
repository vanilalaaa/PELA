import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { WRITING_CEFR_LEVELS, WRITING_QUESTION_TYPES, type WritingField, type WritingIssue } from '@pela/domain'
import { Badge } from '@/core/ui/badge'
import { FormField } from '@/core/ui/form-field'
import { Input } from '@/core/ui/input'
import { errorId } from '@/core/ui/lib/ids'
import { Textarea } from '@/core/ui/textarea'
import type { WritingItemInput } from '../application/writingTypes'
import { selectClass } from './fieldStyles'
import { issueOf, issueText, writingFieldId } from './writingIssues'

export type WritingFieldValues = WritingItemInput

export interface WritingFieldsProps {
  /** Tiền tố id của các ô (duy nhất trong trang), vd. `item-0`. */
  idPrefix: string
  value: WritingFieldValues
  onChange: (patch: Partial<WritingFieldValues>) => void
  issues: readonly WritingIssue[]
  /** Topic cho phép; rỗng (chế độ API, chưa có API-30) thì topic chỉ xem. */
  topics: readonly string[]
  disabled?: boolean
  /** Tag cạnh nhãn "Ghi chú chấm" (vd. "AI đề xuất"). */
  noteTag?: boolean
  /**
   * Loại bài, topic và level chỉ xem: sửa đề đã lưu (`PATCH /admin/question-bank/{itemId}` chỉ nhận nội dung, ghi chú chấm và
   * khoảng số từ).
   */
  classifyReadOnly?: boolean
  /** Phần phụ dưới các ô (vd. cảnh báo đề trùng). */
  children?: ReactNode
}

/**
 * Các ô của một đề Writing (UC-19): đề, ghi chú chấm, loại bài, topic, level, khoảng số từ. Dùng chung cho thẻ ở bản xem trước,
 * trang sửa đề đã lưu và nhập thủ công; lỗi hiện ngay dưới ô (UI-2). Không có Độ khó (ADMIN-FLOW-2).
 */
export function WritingFields({ idPrefix, value, onChange, issues, topics, disabled = false, noteTag = false, classifyReadOnly = false, children }: WritingFieldsProps) {
  const { t } = useTranslation()
  const id = (field: WritingField) => writingFieldId(idPrefix, field)
  const err = (field: WritingField) => {
    const issue = issueOf(issues, field)
    return issue ? issueText(issue, t) : undefined
  }
  const described = (field: WritingField) => (err(field) ? errorId(id(field)) : undefined)
  const topicOptions = topics.includes(value.topic) || !value.topic ? topics : [value.topic, ...topics]
  const typeKnown = (WRITING_QUESTION_TYPES as readonly string[]).includes(value.questionType)
  const levelKnown = (WRITING_CEFR_LEVELS as readonly string[]).includes(value.cefrLevel)
  const num = (raw: string) => (raw === '' ? 0 : Number(raw))
  const shown = (n: number) => (Number.isFinite(n) && n !== 0 ? n : '')

  return (
    <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
      <FormField label={t('writing.fields.text')} htmlFor={id('text')} error={err('text')}>
        <Textarea id={id('text')} rows={3} value={value.text} invalid={!!err('text')} aria-describedby={described('text')} onChange={(e) => onChange({ text: e.target.value })} />
      </FormField>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <label htmlFor={id('scoringNote')} className="font-extrabold text-gray-900">
            {t('writing.fields.scoringNote')}
          </label>
          {noteTag ? <Badge tone="warning">{t('writing.fields.aiSuggested')}</Badge> : null}
        </div>
        <Textarea id={id('scoringNote')} rows={2} value={value.scoringNote} invalid={!!err('scoringNote')} aria-describedby={err('scoringNote') ? errorId(id('scoringNote')) : undefined} onChange={(e) => onChange({ scoringNote: e.target.value })} />
        {err('scoringNote') ? (
          <p id={errorId(id('scoringNote'))} className="text-caption font-bold text-coral-700">
            {err('scoringNote')}
          </p>
        ) : (
          <p className="text-caption font-bold text-gray-500">{t('writing.fields.scoringNoteHint')}</p>
        )}
      </div>

      {classifyReadOnly ? (
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-3 gap-4">
            <FormField label={t('writing.fields.questionType')} htmlFor={id('questionType')}>
              <Input id={id('questionType')} readOnly value={typeKnown ? t(`writing.types.${value.questionType}`) : value.questionType} />
            </FormField>
            <FormField label={t('writing.fields.topic')} htmlFor={id('topic')}>
              <Input id={id('topic')} readOnly value={value.topic} />
            </FormField>
            <FormField label={t('writing.fields.level')} htmlFor={id('cefrLevel')}>
              <Input id={id('cefrLevel')} readOnly value={value.cefrLevel} />
            </FormField>
          </div>
          <p className="text-caption font-bold text-gray-500">{t('writing.fields.classifyLocked')}</p>
        </div>
      ) : (
      <div className="grid grid-cols-3 gap-4">
        <FormField label={t('writing.fields.questionType')} htmlFor={id('questionType')} error={err('questionType')}>
          <select id={id('questionType')} className={selectClass} aria-invalid={!!err('questionType') || undefined} aria-describedby={described('questionType')} value={value.questionType} onChange={(e) => onChange({ questionType: e.target.value })}>
            {!typeKnown ? <option value={value.questionType}>{value.questionType || t('writing.fields.choose')}</option> : null}
            {WRITING_QUESTION_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`writing.types.${type}`)}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={t('writing.fields.topic')} htmlFor={id('topic')} error={err('topic')}>
          {topics.length > 0 ? (
            <select id={id('topic')} className={selectClass} aria-invalid={!!err('topic') || undefined} aria-describedby={described('topic')} value={value.topic} onChange={(e) => onChange({ topic: e.target.value })}>
              {!value.topic ? <option value="">{t('writing.fields.choose')}</option> : null}
              {topicOptions.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
          ) : (
            <Input id={id('topic')} readOnly value={value.topic} invalid={!!err('topic')} aria-describedby={described('topic')} title={t('writing.fields.topicReadOnly')} />
          )}
        </FormField>
        <FormField label={t('writing.fields.level')} htmlFor={id('cefrLevel')} error={err('cefrLevel')}>
          <select id={id('cefrLevel')} className={selectClass} aria-invalid={!!err('cefrLevel') || undefined} aria-describedby={described('cefrLevel')} value={value.cefrLevel} onChange={(e) => onChange({ cefrLevel: e.target.value })}>
            {!levelKnown ? <option value={value.cefrLevel}>{value.cefrLevel || t('writing.fields.choose')}</option> : null}
            {WRITING_CEFR_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        <FormField label={t('writing.fields.minWords')} htmlFor={id('minWords')} error={err('minWords')}>
          <Input id={id('minWords')} type="number" inputMode="numeric" min={0} value={shown(value.minWords)} invalid={!!err('minWords') || !!err('wordRange')} aria-describedby={described('minWords')} onChange={(e) => onChange({ minWords: num(e.target.value) })} />
        </FormField>
        <FormField label={t('writing.fields.maxWords')} htmlFor={id('maxWords')} error={err('maxWords') ?? err('wordRange')}>
          <Input id={id('maxWords')} type="number" inputMode="numeric" min={0} value={shown(value.maxWords)} invalid={!!err('maxWords') || !!err('wordRange')} aria-describedby={err('maxWords') || err('wordRange') ? errorId(id('maxWords')) : undefined} onChange={(e) => onChange({ maxWords: num(e.target.value) })} />
        </FormField>
      </div>
      {children}
    </fieldset>
  )
}
