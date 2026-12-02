import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { notify } from '@/core/ui/notify'
import { SuspendDialog } from '@/core/ui/suspend-dialog'
import { isStaleConflict, mapReportError } from '../application/reportErrors'
import type { UserReport } from '../application/types'
import { reportFailureText } from './reportErrorText'
import { useInvalidateReports } from './useReportsData'

/**
 * Đình chỉ người bị report (UC-29 bước 3, ADMIN-FLOW-6): dùng hộp Đình chỉ chung của đợt Tài khoản, lý do điền sẵn từ report
 * (sửa được), kèm dòng "Đóng n report đang mở về người này". 409 do trạng thái đổi giữa chừng (Admin khác vừa đình chỉ hoặc
 * report đã đóng): đóng hộp, tải lại report và báo trạng thái mới. Lỗi khác giữ hộp mở để thử lại.
 */
export function BanReportDialog({ report, onClose, onDone }: { report: UserReport | null; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const { reports } = useUseCases()
  const invalidate = useInvalidateReports()
  const [error, setError] = useState<string | null>(null)

  const ban = useMutation({
    mutationFn: (spec: { days: number | null; reason: string }) => reports.ban(report!, spec),
    onSuccess: (out) => {
      void invalidate()
      notify.success(t('reports.ban.done', { name: report!.target.fullName, closed: out.closedReports }))
      onDone?.()
      close()
    },
    onError: (e) => {
      const failure = mapReportError(e)
      if (isStaleConflict(failure)) {
        void invalidate()
        notify.error(reportFailureText(failure, t))
        close()
        return
      }
      setError(reportFailureText(failure, t))
    },
  })

  const close = () => {
    setError(null)
    onClose()
  }

  return (
    <SuspendDialog
      key={report?.reportId ?? 'none'}
      open={report !== null}
      onOpenChange={(next) => !next && close()}
      count={1}
      defaultReason={report ? t('reports.ban.defaultReason', { reason: t(`reports.reasons.${report.reason}`) }) : undefined}
      note={report && report.openReportsAboutTarget > 0 ? t('reports.ban.closesOthers', { count: report.openReportsAboutTarget }) : undefined}
      pending={ban.isPending}
      error={error}
      onSubmit={(spec) => {
        setError(null)
        ban.mutate(spec)
      }}
    />
  )
}
