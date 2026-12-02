import { useEffect, useRef, type ComponentProps } from 'react'
import { cn } from './lib/cn'

/** Ô chọn có trạng thái chọn một phần (`indeterminate`). Cần `aria-label` do nơi dùng truyền. */
export function Checkbox({ indeterminate = false, className, ...props }: Omit<ComponentProps<'input'>, 'type'> & { indeterminate?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  return <input ref={ref} type="checkbox" data-slot="checkbox" className={cn('size-5 cursor-pointer rounded accent-blue-500', className)} {...props} />
}
