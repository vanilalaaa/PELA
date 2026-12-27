import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { notify } from '@/core/ui/notify'
import { SuspendDialog } from '@/core/ui/suspend-dialog'
import { canSuspend, partition } from '../application/learnerActions'
import { mapLearnerError } from '../application/learnerErrors'
import type { Learner } from '../application/types'
import { learnerFailureText } from './learnerErrorText'
import { skipText } from './skipText'
import { useInvalidateLearners } from './useLearnersData'

/**
 * Đình chỉ một hoặc nhiều tài khoản (UC-16 bước 3, A1): dùng hộp Đình chỉ chung, một lý do và một thời hạn cho mọi tài khoản.
 * Chỉ tài khoản đang hoạt động được gửi; dòng đang bị đình chỉ hoặc Chờ xóa bị bỏ qua (không rút ngắn đình chỉ vĩnh viễn)
 * và được báo ở dòng phụ của hộp và trong toast. Lỗi giữ hộp mở để thử lại.
 */
export function SuspendLearnersDialog({ targets, onClose, onDone }: { targets: Learner[] | null; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation()
  const { learners } = useUseCases()
  const invalidate = useInvalidateLearners()
  const [error, setError] = useState<string | null>(null)
  const open = targets !== null
  const list = targets ?? []
  const skippedUpFront = partition(list, canSuspend).skipped.length

  const suspend = useMutation({
    mutationFn: (spec: { days: number | null; reason: string }) => learners.suspend(list, spec),
    onSuccess: (out) => {
      void invalidate()
      if (out.done === 0) {
        setError(t('learners.actions.noneSuspended'))
        return
      }
      notify.success(out.skipped.length > 0 ? t('learners.actions.suspendedWithSkipped', { done: out.done, skipped: skipText(out.skipped, t) }) : t('learners.actions.suspended', { count: out.done }))
      onDone?.()
      onClose()
    },
    onError: (e) => setError(learnerFailureText(mapLearnerError(e), t)),
  })

  const close = () => {
    setError(null)
    onClose()
  }

  return (
    <SuspendDialog
      key={list.map((l) => l.userId).join(',')}
      open={open}
      onOpenChange={(next) => !next && close()}
      count={Math.max(1, list.length - skippedUpFront)}
      pending={suspend.isPending}
      error={error}
      note={skippedUpFront > 0 ? t('learners.actions.skipNoteSuspend', { count: skippedUpFront }) : undefined}
      onSubmit={(spec) => {
        setError(null)
        suspend.mutate(spec)
      }}
    />
  )
}
