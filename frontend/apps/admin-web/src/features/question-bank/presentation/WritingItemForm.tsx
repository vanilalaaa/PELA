import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { mergeWritingIssues, validateWritingItem, type WritingIssue } from '@pela/domain'
import { Button } from '@/core/ui/button'
import { InlineAlert } from '@/core/ui/inline-alert'
import { LoadingButton } from '@/core/ui/loading-button'
import { UnsavedChangesGuard } from '@/core/ui/unsaved-changes-guard'
import type { WritingItemInput } from '../application/writingTypes'
import { WritingFields } from './WritingFields'
import { writingFieldId } from './writingIssues'

export interface WritingItemFormProps {
  initial: WritingItemInput
  topics: readonly string[]
  /** Nhãn nút lưu và nhãn khi đang lưu. */
  saveLabel: string
  pendingLabel: string
  saving: boolean
  /** Đã lưu xong (về trang khác không bị hỏi "thay đổi chưa lưu"). */
  saved?: boolean
  /** Khóa mọi ô và ẩn nút lưu (đề đã ngừng sử dụng). */
  readOnly?: boolean
  /** Tắt nút lưu (kèm lý do) khi chưa có thay đổi so với `initial` (sửa đề đã lưu). */
  requireChange?: boolean
  /** Loại bài, topic, level chỉ xem (sửa đề đã lưu). */
  classifyReadOnly?: boolean
  /** Lỗi theo trường do server báo (422) và lỗi chung (503, mất mạng…). */
  serverIssues?: readonly WritingIssue[]
  banner?: ReactNode
  /** Nơi quay về khi bấm Hủy. */
  cancelTo: string
  /** Nút ở đầu thẻ (vd. Ngừng sử dụng). */
  headerActions?: ReactNode
  heading?: string
  onSave: (input: WritingItemInput) => void
}

const same = (a: WritingItemInput, b: WritingItemInput) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Form một đề Writing đã có hoặc nhập thủ công (UC-19 E2, A1). Kiểm bằng `validateWritingItem` (dùng chung với server); lỗi hiện
 * dưới ô sau lần bấm lưu đầu tiên, rồi cập nhật theo từng thay đổi. Server vẫn là nguồn đúng: lỗi 422 gộp vào.
 */
export function WritingItemForm({ initial, topics, saveLabel, pendingLabel, saving, saved = false, readOnly = false, requireChange = false, classifyReadOnly = false, serverIssues = [], banner, cancelTo, headerActions, heading, onSave }: WritingItemFormProps) {
  const { t } = useTranslation()
  const [value, setValue] = useState<WritingItemInput>(initial)
  const [attempted, setAttempted] = useState(false)
  const [dismissedServer, setDismissedServer] = useState(false)
  const rules = useMemo(() => ({ topics }), [topics])
  const clientIssues = useMemo(() => validateWritingItem({ ...value, noteSource: 'file', duplicates: [] }, rules, 0), [value, rules])
  const issues = useMemo(() => mergeWritingIssues(clientIssues, dismissedServer ? [] : serverIssues), [clientIssues, serverIssues, dismissedServer])
  const changed = !same(value, initial)
  const dirty = changed && !saved
  const nothingToSave = requireChange && !changed

  const submit = () => {
    setAttempted(true)
    setDismissedServer(false)
    const first = clientIssues[0]
    if (first) {
      document.getElementById(writingFieldId('item', first.field))?.focus()
      return
    }
    onSave(value)
  }

  return (
    <>
      <UnsavedChangesGuard dirty={dirty} />
      {banner ? <div className="mx-7 mt-5">{banner}</div> : null}
      <form
        noValidate
        aria-label={heading ?? t('writing.form.label')}
        className="mx-7 mt-5 flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!readOnly) submit()
        }}
      >
        {heading || headerActions ? (
          <header className="flex items-center gap-3">
            {heading ? <h2 className="font-display text-heading font-bold text-gray-900">{heading}</h2> : null}
            <div className="ml-auto flex items-center gap-2">{headerActions}</div>
          </header>
        ) : null}
        <WritingFields
          idPrefix="item"
          value={value}
          onChange={(patch) => {
            setDismissedServer(true)
            setValue((v) => ({ ...v, ...patch }))
          }}
          issues={attempted || serverIssues.length > 0 ? issues : []}
          topics={topics}
          disabled={readOnly || saving}
          classifyReadOnly={classifyReadOnly}
        />
        {readOnly ? (
          <InlineAlert tone="info">{t('writing.edit.retiredNote')}</InlineAlert>
        ) : (
          <div className="flex items-center justify-end gap-3 border-t border-gray-200 pt-4">
            {nothingToSave ? <p className="mr-auto text-caption font-bold text-gray-500">{t('writing.edit.nothingChanged')}</p> : null}
            <Button asChild variant="ghost">
              <Link to={cancelTo}>{t('writing.edit.cancel')}</Link>
            </Button>
            <LoadingButton type="submit" loading={saving} loadingLabel={pendingLabel} disabled={nothingToSave}>
              {saveLabel}
            </LoadingButton>
          </div>
        )}
      </form>
      <div className="h-6" />
    </>
  )
}
