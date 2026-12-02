import { useEffect, useRef, type ComponentProps } from 'react'
import { cn } from './lib/cn'

/** Ô chọn có trạng thái chọn một phần (`indeterminate`) và vùng bấm 40×40. Cần `aria-label` do nơi dùng truyền. */
export function Checkbox({ indeterminate = false, className, ...props }: Omit<ComponentProps<'input'>, 'type'> & { indeterminate?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  return (
    <label className="flex size-10 cursor-pointer items-center justify-center">
      <input ref={ref} type="checkbox" data-slot="checkbox" className={cn('size-5 cursor-pointer rounded accent-blue-500', className)} {...props} />
    </label>
  )
}
