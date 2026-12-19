import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { notify } from '@/core/ui/notify'
import { isStaleConflict, mapReportError } from '../application/reportErrors'
import type { AppReport } from '../application/types'
import { reportFailureText } from './reportErrorText'
import { useInvalidateReports } from './useReportsData'

/** Bỏ qua một báo lỗi ứng dụng (UC-31): xác nhận, không cần ghi chú. Ảnh chụp bị xóa khi report đóng (DI-7). */
export function DismissAppReportDialog({ report, onClose, onDone }: { report: AppReport | null; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const { reports } = useUseCases()
  const invalidate = useInvalidateReports()
  const dismiss = useMutation({
    mutationFn: () => reports.dismissApp(report!),
    onSuccess: () => {
      void invalidate()
      notify.success(t('reports.app.dismiss.done'))
      onDone?.()
      onClose()
    },
    onError: (e) => {
      const failure = mapReportError(e)
      if (isStaleConflict(failure)) void invalidate()
      notify.error(reportFailureText(failure, t))
      onClose()
    },
  })
  return (
    <ConfirmDialog
      open={report !== null}
      onOpenChange={(next) => !next && onClose()}
      title={t('reports.app.dismiss.title')}
      description={t('reports.app.dismiss.body')}
      confirmLabel={t('reports.app.dismiss.confirm')}
      pending={dismiss.isPending}
      pendingLabel={t('reports.app.dismiss.pending')}
      onConfirm={() => dismiss.mutate()}
    />
  )
}
