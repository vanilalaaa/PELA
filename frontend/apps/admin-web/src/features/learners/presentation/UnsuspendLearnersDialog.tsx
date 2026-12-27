import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { notify } from '@/core/ui/notify'
import { canUnsuspend, partition } from '../application/learnerActions'
import { mapLearnerError } from '../application/learnerErrors'
import type { Learner } from '../application/types'
import { learnerFailureText } from './learnerErrorText'
import { skipText } from './skipText'
import { useInvalidateLearners } from './useLearnersData'

/** Gỡ đình chỉ một hoặc nhiều tài khoản có xác nhận (UC-16 bước 4, A1). Chỉ tài khoản đang bị đình chỉ được gửi; dòng khác bị bỏ qua và báo. */
export function UnsuspendLearnersDialog({ targets, onClose, onDone }: { targets: Learner[] | null; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const { learners } = useUseCases()
  const invalidate = useInvalidateLearners()
  const list = targets ?? []
  const { eligible, skipped } = partition(list, canUnsuspend)

  const unsuspend = useMutation({
    mutationFn: () => learners.unsuspend(list),
    onSuccess: (out) => {
      void invalidate()
      if (out.done === 0) {
        notify.error(t('learners.actions.noneUnsuspended'))
        return
      }
      notify.success(out.skipped.length > 0 ? t('learners.actions.unsuspendedWithSkipped', { done: out.done, skipped: skipText(out.skipped, t) }) : t('learners.actions.unsuspended', { count: out.done }))
      onDone?.()
      onClose()
    },
    // Lỗi: giữ hộp mở (và lựa chọn của trang) để thử lại.
    onError: (e) => notify.error(learnerFailureText(mapLearnerError(e), t)),
  })

  const body = eligible.length === 1 ? t('learners.unsuspend.bodyOne', { name: eligible[0]!.fullName }) : t('learners.unsuspend.bodyMany', { count: eligible.length })
  return (
    <ConfirmDialog
      open={targets !== null}
      onOpenChange={(next) => !next && onClose()}
      title={eligible.length > 1 ? t('learners.unsuspend.titleMany', { count: eligible.length }) : t('learners.unsuspend.title')}
      description={skipped.length > 0 ? `${body} ${t('learners.actions.skipNoteUnsuspend', { count: skipped.length })}` : body}
      confirmLabel={t('learners.unsuspend.confirm')}
      pendingLabel={t('learners.unsuspend.pending')}
      pending={unsuspend.isPending}
      onConfirm={() => unsuspend.mutate()}
    />
  )
}
