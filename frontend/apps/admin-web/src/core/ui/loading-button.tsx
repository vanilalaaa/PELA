import { CircleNotch } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Button, type ButtonProps } from './button'

/** Button có trạng thái đang xử lý: khóa bấm, `aria-busy`, icon xoay và thông báo cho trình đọc màn hình. */
export function LoadingButton({ loading = false, disabled, children, ...props }: ButtonProps & { loading?: boolean }) {
  const { t } = useTranslation()
  return (
    <Button disabled={disabled || loading} aria-busy={loading} {...props}>
      {loading ? <CircleNotch aria-hidden="true" size={20} weight="bold" className="animate-spin" /> : null}
      {children}
      {loading ? <span className="sr-only">{t('common.processing')}</span> : null}
    </Button>
  )
}
