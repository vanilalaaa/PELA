import type { ComponentProps } from 'react'
import { cn } from './lib/cn'

export interface InputProps extends ComponentProps<'input'> {
  /** Ô có lỗi: viền coral và `aria-invalid`. */
  invalid?: boolean
}

/** Ô nhập (Figma Input): cao 52, viền 2, bo 16; viền blue-500 khi focus; ô lỗi giữ viền và vòng focus coral. */
export function Input({ className, invalid = false, type = 'text', ...props }: InputProps) {
  return (
    <input
      data-slot="input"
      type={type}
      aria-invalid={invalid || undefined}
      className={cn(
        'h-13 w-full rounded-input border-2 bg-white px-4 text-[1rem] leading-[1.375rem] font-semibold text-gray-900 outline-none placeholder:text-gray-400 focus:border-blue-500 disabled:bg-gray-100 disabled:text-gray-400',
        invalid ? 'border-coral-500 focus:border-coral-500 focus:ring-2 focus:ring-coral-500/25' : 'border-gray-200 focus:ring-2 focus:ring-blue-500/25',
        className,
      )}
      {...props}
    />
  )
}
