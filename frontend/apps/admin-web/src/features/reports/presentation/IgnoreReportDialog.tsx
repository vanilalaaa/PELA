import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { notify } from '@/core/ui/notify'
import { isStaleConflict, mapReportError } from '../application/reportErrors'
import type { UserReport } from '../application/types'
import { reportFailureText } from './reportErrorText'
import { useInvalidateReports } from './useReportsData'

/**
 * Bỏ qua một report (UC-29 bước 3, Admin.Moderation.Ignore): hộp xác nhận, xong thì toast và tải lại. Không cần ghi chú.
 * 409 (report đã được xử lý ở nơi khác): tải lại và báo trạng thái mới. Lỗi khác báo bằng toast, hộp đóng để thử lại.
 */
export function IgnoreReportDialog({ report, onClose, onDone }: { report: UserReport | null; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const { reports } = useUseCases()
  const invalidate = useInvalidateReports()

  const ignore = useMutation({
    mutationFn: () => reports.ignore(report!),
    onSuccess: () => {
      void invalidate()
      notify.success(t('reports.ignore.done'))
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
      title={t('reports.ignore.title')}
      description={t('reports.ignore.body')}
      confirmLabel={t('reports.ignore.confirm')}
      pending={ignore.isPending}
      pendingLabel={t('reports.ignore.pending')}
      onConfirm={() => ignore.mutate()}
    />
  )
}
