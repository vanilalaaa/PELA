import { X } from '@phosphor-icons/react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from './lib/cn'

export interface DrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** Chip trạng thái cạnh tiêu đề (vd. "Chờ xử lý"). */
  badge?: ReactNode
  /** Mô tả cho trình đọc màn hình (không hiện ra). */
  description: string
  children: ReactNode
  /** Hàng nút cố định ở chân drawer. */
  footer?: ReactNode
  /** Đang xử lý: chặn Esc và bấm ra ngoài. */
  pending?: boolean
}

/**
 * Drawer bên phải (Figma G · Report chi tiết, 500 px): hộp thoại modal của Radix nên có bẫy focus, Esc và trả focus về chỗ mở.
 * Thân cuộn riêng, chân cố định. Nơi gọi giữ trạng thái mở (thường là query `?report=`).
 */
export function Drawer({ open, onOpenChange, title, badge, description, children, footer, pending = false }: DrawerProps) {
  const { t } = useTranslation()
  const block = (e: Event) => {
    if (pending) e.preventDefault()
  }
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <DialogPrimitive.Content
          aria-busy={pending}
          onEscapeKeyDown={block}
          onPointerDownOutside={block}
          onInteractOutside={block}
          className={cn('fixed inset-y-0 right-0 z-40 flex w-125 max-w-full flex-col rounded-l-dialog border-l border-gray-300 bg-white shadow-lg outline-none')}
        >
          <header className="flex items-center gap-3 px-7 pt-6 pb-4">
            <DialogPrimitive.Title className="font-display text-heading font-bold text-gray-900">{title}</DialogPrimitive.Title>
            {badge}
            <DialogPrimitive.Close
              aria-label={t('common.close')}
              disabled={pending}
              className="ml-auto flex size-10 cursor-pointer items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X aria-hidden="true" size={22} weight="bold" />
            </DialogPrimitive.Close>
          </header>
          <DialogPrimitive.Description className="sr-only">{description}</DialogPrimitive.Description>
          <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-4">{children}</div>
          {footer ? <footer className="flex justify-end gap-2.5 px-7 py-5">{footer}</footer> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
