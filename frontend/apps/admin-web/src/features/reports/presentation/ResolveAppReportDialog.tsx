import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { Button } from '@/core/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/core/ui/dialog'
import { FormField } from '@/core/ui/form-field'
import { InlineAlert } from '@/core/ui/inline-alert'
import { LoadingButton } from '@/core/ui/loading-button'
import { notify } from '@/core/ui/notify'
import { Textarea } from '@/core/ui/textarea'
import { isStaleConflict, mapReportError } from '../application/reportErrors'
import type { AppReport } from '../application/types'
import { reportFailureText } from './reportErrorText'
import { useInvalidateReports } from './useReportsData'

export const APP_NOTE_MAX = 500

/**
 * "Xử lý xong" một báo lỗi ứng dụng (UC-31): ghi chú xử lý không bắt buộc, tối đa 500 ký tự. Xong thì ảnh chụp bị xóa (DI-7).
 * 409 (report đã đóng ở nơi khác): tải lại, đóng hộp và báo trạng thái mới. Lỗi khác giữ hộp mở để thử lại.
 */
export function ResolveAppReportDialog({ report, onClose, onDone }: { report: AppReport | null; onClose: () => void; onDone?: () => void }) {
  return (
    <Dialog open={report !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-140 max-w-[calc(100vw-2rem)]">{report ? <Form key={report.reportId} report={report} onClose={onClose} onDone={onDone} /> : null}</DialogContent>
    </Dialog>
  )
}

function Form({ report, onClose, onDone }: { report: AppReport; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const { reports } = useUseCases()
  const invalidate = useInvalidateReports()
  const id = useId()
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const tooLong = note.trim().length > APP_NOTE_MAX

  const resolve = useMutation({
    mutationFn: () => reports.resolveApp(report, note),
    onSuccess: () => {
      void invalidate()
      notify.success(t('reports.app.resolve.done'))
      onDone?.()
      onClose()
    },
    onError: (e) => {
      const failure = mapReportError(e)
      if (isStaleConflict(failure)) {
        void invalidate()
        notify.error(reportFailureText(failure, t))
        onClose()
        return
      }
      setError(reportFailureText(failure, t))
    },
  })

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (tooLong) return
        setError(null)
        resolve.mutate()
      }}
    >
      <DialogTitle className="font-display text-heading font-bold text-gray-900">{t('reports.app.resolve.title')}</DialogTitle>
      <DialogDescription className="text-gray-700">{t('reports.app.resolve.body')}</DialogDescription>
      <FormField label={t('reports.app.resolve.note')} htmlFor={`${id}-note`} error={tooLong ? t('reports.app.resolve.tooLong', { max: APP_NOTE_MAX }) : undefined}>
        <Textarea id={`${id}-note`} rows={4} placeholder={t('reports.app.resolve.notePlaceholder')} invalid={tooLong} disabled={resolve.isPending} value={note} onChange={(e) => setNote(e.target.value)} />
      </FormField>
      <p className="-mt-2 text-right text-caption font-semibold text-gray-500">{t('suspend.counter', { n: note.trim().length, max: APP_NOTE_MAX })}</p>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <div className="flex justify-end gap-2.5 pt-1.5">
        <Button variant="ghost" disabled={resolve.isPending} onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <LoadingButton type="submit" loading={resolve.isPending} loadingLabel={t('reports.app.resolve.pending')}>
          {t('reports.app.resolve.confirm')}
        </LoadingButton>
      </div>
    </form>
  )
}
