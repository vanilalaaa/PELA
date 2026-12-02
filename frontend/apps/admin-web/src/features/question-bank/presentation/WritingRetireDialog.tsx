import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { notify } from '@/core/ui/notify'
import { mapImportError, type ImportFailure } from '../application/importErrors'
import { useInvalidateWriting } from './useWritingData'
import { writingFailureText } from './writingErrorText'

/**
 * Hộp xác nhận "Ngừng sử dụng" đề Writing (BR-25): ngừng đề làm hết hạn cache đề AI sinh từ đề này nên phải nói rõ trước khi xác nhận.
 * Dùng chung cho nút ở trang sửa và thao tác ở hàng danh sách. `itemId` null = đóng.
 */
export function WritingRetireDialog({ itemId, onClose, onRetired, onFailed }: { itemId: string | null; onClose: () => void; onRetired?: () => void; onFailed?: (failure: ImportFailure) => void }) {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const invalidate = useInvalidateWriting()
  const retire = useMutation({
    mutationFn: (id: string) => writing.import.retireItem(id),
    onSuccess: () => {
      onClose()
      notify.success(t('writing.retire.done'))
      void invalidate()
      onRetired?.()
    },
    onError: (error) => {
      const failure = mapImportError(error)
      onClose()
      if (onFailed) onFailed(failure)
      else notify.error(writingFailureText(failure, t))
      void invalidate()
    },
  })
  return (
    <ConfirmDialog
      open={itemId !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t('writing.retire.title')}
      description={`${t('writing.retire.body')} ${t('writing.retire.cache')}`}
      confirmLabel={t('writing.retire.action')}
      pendingLabel={t('writing.retire.pending')}
      destructive
      pending={retire.isPending}
      onConfirm={() => itemId && retire.mutate(itemId)}
    />
  )
}
