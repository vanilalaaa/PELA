import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { notify } from '@/core/ui/notify'
import { canIgnoreReport } from '../application/reportActions'
import { mapReportError } from '../application/reportErrors'
import type { UserReport } from '../application/types'
import { reportFailureText } from './reportErrorText'
import { useInvalidateReports } from './useReportsData'

/**
 * Bỏ qua nhiều report cùng lúc (UC-29 A1) qua `POST /admin/reports/ignore-batch` (API-33), ở cả chế độ API và mock. Chỉ report còn mở được gửi;
 * dòng còn lại bị bỏ qua và báo trong toast. Lỗi: giữ hộp và lựa chọn để thử lại.
 */
export function IgnoreReportsDialog({ targets, onClose, onDone }: { targets: UserReport[] | null; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const { reports } = useUseCases()
  const invalidate = useInvalidateReports()
  const list = targets ?? []
  const eligible = list.filter(canIgnoreReport)
  const skippedCount = list.length - eligible.length

  const ignore = useMutation({
    mutationFn: () => reports.ignoreMany(list),
    onSuccess: (out) => {
      void invalidate()
      notify.success(out.skipped > 0 ? t('reports.ignore.doneManyWithSkipped', { done: out.done, skipped: out.skipped }) : t('reports.ignore.doneMany', { count: out.done }))
      onDone?.()
      onClose()
    },
    onError: (e) => notify.error(reportFailureText(mapReportError(e), t)),
  })

  const body = t('reports.ignore.bodyMany', { count: eligible.length })
  return (
    <ConfirmDialog
      open={targets !== null}
      onOpenChange={(next) => !next && onClose()}
      title={t('reports.ignore.titleMany', { count: eligible.length })}
      description={skippedCount > 0 ? `${body} ${t('reports.ignore.skipNote', { count: skippedCount })}` : body}
      confirmLabel={t('reports.ignore.confirm')}
      pendingLabel={t('reports.ignore.pending')}
      pending={ignore.isPending}
      onConfirm={() => ignore.mutate()}
    />
  )
}
