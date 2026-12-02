import { Eye, EyeSlash } from '@phosphor-icons/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input, type InputProps } from './input'

/** Ô mật khẩu có nút hiện/ẩn (`aria-pressed`, nhãn từ vi.json). Nút không nhận Tab thừa: vẫn focus được bằng bàn phím. */
export function PasswordInput({ className, ...props }: Omit<InputProps, 'type'>) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input type={visible ? 'text' : 'password'} className={`pr-12 ${className ?? ''}`} {...props} />
      <button
        type="button"
        aria-label={visible ? t('ui.password.hide') : t('ui.password.show')}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
      >
        {visible ? <EyeSlash aria-hidden="true" size={20} weight="bold" /> : <Eye aria-hidden="true" size={20} weight="bold" />}
      </button>
    </div>
  )
}
