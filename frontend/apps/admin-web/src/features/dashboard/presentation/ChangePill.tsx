import { ArrowDownRight, ArrowUpRight } from '@phosphor-icons/react'
import { cn } from '@/core/ui/lib/cn'
import { formatSigned } from '../application/dashboardStats'

/** Viên phần trăm thay đổi (Figma Trend pill): tăng nền xanh lá, giảm nền coral; `suffix` ghép sau số (vd. "so với 7 ngày trước đó"). */
export function ChangePill({ value, suffix }: { value: number; suffix?: string }) {
  const down = value < 0
  const Arrow = down ? ArrowDownRight : ArrowUpRight
  const text = `${formatSigned(value)}%`
  return (
    <span className={cn('inline-flex items-center gap-0.75 rounded-full px-2 py-0.5 text-caption font-bold', down ? 'bg-coral-100 text-coral-700' : 'bg-success-bg text-success-fg')}>
      <Arrow aria-hidden="true" size={12} weight="bold" />
      {suffix ? `${text} ${suffix}` : text}
    </span>
  )
}
