import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from './lib/cn'

/** Chip trạng thái trong bảng. Nhãn do trang truyền (tiếng Việt qua vi.json); màu chỉ là sắc thái. */
const badgeVariants = cva('inline-flex items-center rounded-full px-2.5 py-0.5 text-caption leading-4 font-bold whitespace-nowrap', {
  variants: {
    tone: {
      success: 'bg-success-bg text-success-fg',
      warning: 'bg-amber-500/20 text-amber-700',
      danger: 'bg-coral-100 text-coral-700',
      neutral: 'bg-gray-100 text-gray-700',
    },
  },
  defaultVariants: { tone: 'neutral' },
})

export type BadgeProps = ComponentProps<'span'> & VariantProps<typeof badgeVariants>

export function Badge({ tone, className, ...props }: BadgeProps) {
  return <span data-slot="badge" data-tone={tone ?? 'neutral'} className={cn(badgeVariants({ tone }), className)} {...props} />
}
