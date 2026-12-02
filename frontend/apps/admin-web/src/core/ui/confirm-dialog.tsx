import { useTranslation } from 'react-i18next'
import { Button } from './button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog'
import { LoadingButton } from './loading-button'

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel: string
  cancelLabel?: string
  /** Hành động phá hủy (xóa, đình chỉ…): nút xác nhận màu coral. */
  destructive?: boolean
  /** Đang xử lý: giữ tiêu đề và nội dung, "Hủy" vô hiệu, nút chính hiện vòng xoay và `pendingLabel`; chặn bấm ra ngoài và Esc. */
  pending?: boolean
  /** Nhãn nút chính khi đang xử lý (ví dụ "Đang xóa"). */
  pendingLabel?: string
  onConfirm: () => void
}

/** Hộp xác nhận dùng cho mọi thao tác phá hủy của Admin (ADMIN-FLOW-8, BR-33). */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel, destructive = false, pending = false, pendingLabel, onConfirm }: ConfirmDialogProps) {
  const { t } = useTranslation()
  const block = (e: Event) => {
    if (pending) e.preventDefault()
  }
  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <DialogContent onEscapeKeyDown={block} onPointerDownOutside={block} onInteractOutside={block} aria-busy={pending}>
        <DialogTitle className="font-display text-heading font-bold text-gray-900">{title}</DialogTitle>
        {description ? <DialogDescription className="text-gray-700">{description}</DialogDescription> : null}
        <div className="flex justify-end gap-2.5 pt-1.5">
          <Button variant="ghost" disabled={pending} onClick={() => onOpenChange(false)}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <LoadingButton variant={destructive ? 'destructive' : 'primary'} loading={pending} loadingLabel={pendingLabel} onClick={onConfirm}>
            {confirmLabel}
          </LoadingButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
