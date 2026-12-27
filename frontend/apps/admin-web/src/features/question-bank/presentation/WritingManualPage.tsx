import { ArrowLeft } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router'
import { WRITING_WORD_LIMITS, type WritingIssue } from '@pela/domain'
import { useUseCases } from '@/app/useCases'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { Button } from '@/core/ui/button'
import { InlineAlert } from '@/core/ui/inline-alert'
import { notify } from '@/core/ui/notify'
import { PageHeader } from '@/core/ui/page-header'
import { mapImportError, type ImportFailure } from '../application/importErrors'
import type { WritingCreated, WritingItemInput } from '../application/writingTypes'
import { DuplicateWarning } from './DuplicateWarning'
import { WritingItemForm } from './WritingItemForm'
import { useInvalidateWriting, useWritingOptions } from './useWritingData'
import { writingFailureText } from './writingErrorText'

const BLANK: WritingItemInput = { text: '', scoringNote: '', topic: '', cefrLevel: 'A1', questionType: 'paragraph', minWords: WRITING_WORD_LIMITS.min, maxWords: WRITING_WORD_LIMITS.max }

/**
 * Nhập thủ công một đề Writing (UC-19 E2): `/question-bank/new/writing/manual`. Chỉ có khi catalog khai `manualEntry` (mock;
 * API-37 chưa có endpoint nên chế độ API ẩn). Lưu tính embedding; lỗi AI (503) giữ nguyên nội dung đã nhập.
 */
export function WritingManualPage() {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const options = useWritingOptions()
  const invalidate = useInvalidateWriting()
  const navigate = useNavigate()
  const [failure, setFailure] = useState<ImportFailure | null>(null)
  const [saved, setSaved] = useState(false)
  // Đề vừa tạo giống đề có sẵn: ở lại trang để Admin xem cảnh báo (không chặn lưu, BR-34).
  const [created, setCreated] = useState<WritingCreated | null>(null)
  useDocumentTitle(t('writing.manual.title'))

  const create = useMutation({
    mutationFn: (input: WritingItemInput) => writing.import.createItem(input),
    onSuccess: (result) => {
      setSaved(true)
      notify.success(t('writing.manual.done'))
      void invalidate()
      if (result.duplicates.length > 0) {
        setCreated(result)
        return
      }
      // Chờ bộ chặn "thay đổi chưa lưu" nhận `saved` rồi mới chuyển trang.
      setTimeout(() => navigate('/question-bank?tab=writing'), 0)
    },
    onError: (error) => setFailure(mapImportError(error)),
  })

  // Nhập thủ công (API-37) không có trong thiết kế: chạy API thật thì khai `manualEntry = false` và trang này quay về danh sách.
  const allowed = writing.catalog.capabilities.manualEntry
  const serverIssues: WritingIssue[] = failure?.kind === 'itemInvalid' ? failure.issues : []
  return (
    <>
      <PageHeader
        title={t('writing.manual.title')}
        description={t('writing.manual.subtitle')}
        actions={
          <Button asChild variant="ghost">
            <Link to="/question-bank?tab=writing">
              <ArrowLeft aria-hidden="true" size={18} weight="bold" />
              {t('writing.back')}
            </Link>
          </Button>
        }
      />
      {allowed && created ? (
        <section aria-labelledby="writing-manual-created" className="mx-7 mt-5 flex max-w-3xl flex-col gap-3">
          <h2 id="writing-manual-created" className="font-display text-heading font-bold text-gray-900">
            {t('writing.manual.createdDuplicateTitle')}
          </h2>
          <p className="text-gray-700">{t('writing.manual.createdDuplicateBody')}</p>
          <DuplicateWarning duplicates={created.duplicates} />
          <div className="flex gap-3">
            <Button asChild variant="secondary">
              <Link to={`/question-bank/writing/${created.item.itemId}`}>{t('writing.manual.openCreated')}</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/question-bank?tab=writing">{t('writing.manual.backToList')}</Link>
            </Button>
          </div>
        </section>
      ) : allowed ? (
        <WritingItemForm
          initial={BLANK}
          topics={options.topics}
          saveLabel={t('writing.save.action')}
          pendingLabel={t('writing.save.pending')}
          saving={create.isPending}
          saved={saved}
          serverIssues={serverIssues}
          cancelTo="/question-bank?tab=writing"
          banner={failure ? <InlineAlert>{writingFailureText(failure, t)}</InlineAlert> : null}
          onSave={(input) => {
            setFailure(null)
            create.mutate(input)
          }}
        />
      ) : (
        <Navigate to="/question-bank?tab=writing" replace />
      )}
    </>
  )
}
