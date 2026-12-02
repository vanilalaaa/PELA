import { Info, WarningCircle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { cn } from './lib/cn'

/** Banner trong trang (lỗi hoặc thông tin). `role="alert"` để trình đọc màn hình đọc ngay khi hiện. */
export function InlineAlert({ tone = 'error', children, className }: { tone?: 'error' | 'info'; children: ReactNode; className?: string }) {
  const Icon = tone === 'error' ? WarningCircle : Info
  return (
    <div
      role="alert"
      data-slot="inline-alert"
      className={cn(
        'flex items-start gap-2.5 rounded-xl border-2 px-3.5 py-3 font-bold',
        tone === 'error' ? 'border-coral-500 bg-coral-100 text-coral-700' : 'border-blue-300 bg-blue-50 text-blue-700',
        className,
      )}
    >
      <Icon aria-hidden="true" size={20} weight="bold" className="mt-px shrink-0" />
      <div>{children}</div>
    </div>
  )
}
