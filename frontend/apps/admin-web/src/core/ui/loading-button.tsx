import { CircleNotch } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Button, type ButtonProps } from './button'
import { cn } from './lib/cn'

export interface LoadingButtonProps extends ButtonProps {
  loading?: boolean
  /** Nhãn hiện khi đang xử lý (ví dụ "Đang xóa"); không có thì giữ nhãn cũ kèm chữ ẩn cho trình đọc màn hình. */
  loadingLabel?: string
}

/**
 * Button có trạng thái đang xử lý: giữ màu của biến thể (chỉ giảm độ đậm), icon xoay, `aria-busy`.
 * Dùng `aria-disabled` thay cho `disabled` để không đổi sang màu xám và vẫn giữ focus trong hộp thoại; bấm bị chặn.
 */
export function LoadingButton({ loading = false, loadingLabel, children, className, onClick, ...props }: LoadingButtonProps) {
  const { t } = useTranslation()
  return (
    <Button
      aria-busy={loading}
      aria-disabled={loading || undefined}
      className={cn(loading && 'cursor-progress opacity-70 hover:opacity-70', className)}
      onClick={(e) => (loading ? e.preventDefault() : onClick?.(e))}
      {...props}
    >
      {loading ? <CircleNotch aria-hidden="true" size={20} weight="bold" className="animate-spin" /> : null}
      {loading && loadingLabel ? loadingLabel : children}
      {loading && !loadingLabel ? <span className="sr-only">{t('common.processing')}</span> : null}
    </Button>
  )
}
