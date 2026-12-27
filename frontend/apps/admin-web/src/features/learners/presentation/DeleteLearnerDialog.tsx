import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { formatDate } from '@/core/format'
import { Button } from '@/core/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/core/ui/dialog'
import { FormField } from '@/core/ui/form-field'
import { InlineAlert } from '@/core/ui/inline-alert'
import { Input } from '@/core/ui/input'
import { errorId } from '@/core/ui/lib/ids'
import { LoadingButton } from '@/core/ui/loading-button'
import { notify } from '@/core/ui/notify'
import { matchesEmail } from '../application/learnerActions'
import { mapLearnerError } from '../application/learnerErrors'
import type { Learner } from '../application/types'
import { learnerFailureText } from './learnerErrorText'
import { useInvalidateLearners } from './useLearnersData'

/**
 * Xóa từng tài khoản (UC-16 bước 5, BR-33, ADMIN-FLOW-4). Nêu hệ quả (đăng xuất mọi thiết bị, ẩn ngay, xóa vĩnh viễn sau
 * `graceDays` ngày do server trả; server chưa trả số ngày (API-73) thì nói chung chung, không hoàn tác) và yêu cầu nhập đúng email; nút Xóa khóa tới khi khớp. Không có xóa hàng loạt.
 */
export function DeleteLearnerDialog({ target, graceDays, onClose }: { target: Learner | null; graceDays: number | null; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(next) => !next && onClose()}>
      {target ? <DeleteBody key={target.userId} learner={target} graceDays={graceDays} onClose={onClose} /> : null}
    </Dialog>
  )
}

function DeleteBody({ learner, graceDays, onClose }: { learner: Learner; graceDays: number | null; onClose: () => void }) {
  const { t } = useTranslation()
  const { learners } = useUseCases()
  const invalidate = useInvalidateLearners()
  const id = useId()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const matched = matchesEmail(email, learner.email)

  const remove = useMutation({
    mutationFn: () => learners.remove(learner),
    onSuccess: (out) => {
      void invalidate()
      notify.success(out.deletionScheduledAt ? t('learners.delete.done', { name: learner.fullName, date: formatDate(out.deletionScheduledAt) }) : t('learners.delete.doneNoDate', { name: learner.fullName }))
      onClose()
    },
    onError: (e) => setError(learnerFailureText(mapLearnerError(e), t)),
  })
  const pending = remove.isPending
  const block = (e: Event) => {
    if (pending) e.preventDefault()
  }
  const submit = () => {
    if (!matched || pending) return
    setError(null)
    remove.mutate()
  }

  return (
    <DialogContent onEscapeKeyDown={block} onPointerDownOutside={block} onInteractOutside={block} aria-busy={pending} className="w-130 max-w-[calc(100vw-2rem)]">
      <DialogTitle className="font-display text-heading font-bold text-gray-900">{t('learners.delete.title')}</DialogTitle>
      <DialogDescription className="text-gray-700">{graceDays === null ? t('learners.delete.bodyNoDays') : t('learners.delete.body', { name: learner.fullName, days: graceDays })}</DialogDescription>
      <form
        className="flex flex-col gap-3.5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <FormField label={t('learners.delete.confirmLabel', { email: learner.email })} htmlFor={`${id}-email`}>
          <Input
            id={`${id}-email`}
            type="text"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={error ? errorId(`${id}-email`) : undefined}
            disabled={pending}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              setError(null)
            }}
          />
        </FormField>
        {error ? (
          <div id={errorId(`${id}-email`)}>
            <InlineAlert>{error}</InlineAlert>
          </div>
        ) : null}
        <div className="flex justify-end gap-2.5 pt-1.5">
          <Button variant="ghost" disabled={pending} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <LoadingButton type="submit" variant="destructive" disabled={!matched && !pending} loading={pending} loadingLabel={t('learners.delete.pending')}>
            {t('learners.delete.confirm')}
          </LoadingButton>
        </div>
      </form>
    </DialogContent>
  )
}
