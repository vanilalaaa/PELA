import { Check } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/core/ui/lib/cn'

export type ImportStep = 1 | 2 | 3

/** Ba bước nhập (ADMIN-FLOW-1): Tải tệp → Xem trước → bước cuối (Listening: Giọng và audio; Writing: Lưu vào kho). `ns` là nhánh chữ. */
export function ImportSteps({ step, ns = 'listening', last = 'audio' }: { step: ImportStep; ns?: string; last?: string }) {
  const { t } = useTranslation()
  const items = [t(`${ns}.steps.upload`), t(`${ns}.steps.preview`), t(`${ns}.steps.${last}`)]
  return (
    <ol aria-label={t(`${ns}.steps.label`)} className="flex items-center gap-4 px-7 pt-4">
      {items.map((label, i) => {
        const n = (i + 1) as ImportStep
        const done = n < step
        const current = n === step
        return (
          <li key={label} aria-current={current ? 'step' : undefined} className="flex items-center gap-2">
            <span
              className={cn(
                'flex size-6 items-center justify-center rounded-full text-caption font-extrabold',
                done ? 'bg-blue-500 text-white' : current ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-500',
              )}
            >
              {done ? <Check aria-hidden="true" size={14} weight="bold" /> : n}
            </span>
            <span className={cn('font-bold', current ? 'text-gray-900' : 'text-gray-500')}>{label}</span>
            {i < items.length - 1 ? <span aria-hidden="true" className="ml-2 h-px w-10 bg-gray-300" /> : null}
          </li>
        )
      })}
    </ol>
  )
}
