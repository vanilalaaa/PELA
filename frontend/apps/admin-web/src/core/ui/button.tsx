import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from './lib/cn'

/** Biến thể theo Figma PELA/Button (pill, Baloo 2 Bold): primary, secondary, soft, ghost, destructive (coral). */
const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full font-display font-bold transition-colors disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 disabled:shadow-none',
  {
    variants: {
      variant: {
        primary: 'bg-blue-500 text-white shadow-primary hover:bg-blue-700',
        secondary: 'border-2 border-blue-200 bg-white text-blue-700 hover:bg-blue-50',
        soft: 'bg-blue-50 text-blue-700 hover:bg-blue-100',
        ghost: 'bg-transparent text-blue-700 hover:bg-blue-50',
        /** Nút chính của hộp phá hủy (xóa, đình chỉ…): nền đỏ đậm, chữ trắng. */
        destructive: 'bg-coral-700 text-white hover:opacity-90',
        /** Nút phụ phá hủy trong bảng: nền coral nhạt. */
        'destructive-soft': 'bg-coral-100 text-coral-700 hover:bg-coral-500 hover:text-white',
      },
      size: {
        sm: 'h-9 px-4 text-body',
        md: 'h-12 px-[22px] text-[1rem] leading-5',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export function Button({ className, variant, size, asChild = false, type = 'button', ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  return <Comp data-slot="button" type={asChild ? undefined : type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
}

