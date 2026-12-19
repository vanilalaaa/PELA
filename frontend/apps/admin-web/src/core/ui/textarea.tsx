import type { ComponentProps } from 'react'
import { cn } from './lib/cn'

export interface TextareaProps extends ComponentProps<'textarea'> {
  /** Ô có lỗi: viền coral và `aria-invalid`. */
  invalid?: boolean
}

/** Ô nhập nhiều dòng, cùng hình thức với `Input` (viền 2, bo 16, viền blue-500 khi focus; lỗi thì coral). */
export function Textarea({ className, invalid = false, rows = 3, ...props }: TextareaProps) {
  return (
    <textarea
      data-slot="textarea"
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        'w-full resize-y rounded-input border-2 bg-white px-4 py-3 text-[1rem] leading-[1.375rem] font-semibold text-gray-900 outline-none placeholder:text-gray-400 focus:border-blue-500 disabled:bg-gray-100 disabled:text-gray-400',
        invalid ? 'border-coral-500 focus:border-coral-500 focus:ring-2 focus:ring-coral-500/25' : 'border-gray-200 focus:ring-2 focus:ring-blue-500/25',
        className,
      )}
      {...props}
    />
  )
}
