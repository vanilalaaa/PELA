import { Copy } from '@phosphor-icons/react'
import { cn } from '@/core/ui/lib/cn'
import { notify } from '@/core/ui/notify'

/**
 * Nút biểu tượng sao chép một đoạn chữ (vd. email ở danh sách tài khoản, GAP-125). Sao chép xong báo `copiedMessage`; trình duyệt
 * từ chối (không có quyền, trang không chạy HTTPS) thì báo `failedMessage`. Nằm trong hàng bảng bấm được: là nút nên bấm không mở hàng.
 */
export function CopyButton({ text, label, copiedMessage, failedMessage, className }: { text: string; label: string; copiedMessage: string; failedMessage: string; className?: string }) {
  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(text)
      notify.success(copiedMessage)
    } catch {
      notify.error(failedMessage)
    }
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => void copy()}
      className={cn('flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-500', className)}
    >
      <Copy aria-hidden="true" size={16} weight="bold" />
    </button>
  )
}
