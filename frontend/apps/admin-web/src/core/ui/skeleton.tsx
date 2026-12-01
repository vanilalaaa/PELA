import type { ComponentProps } from 'react'
import { cn } from './lib/cn'

/** Khối giữ chỗ khi đang tải; ẩn với trình đọc màn hình (trạng thái tải được thông báo ở vùng cha). */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div aria-hidden="true" data-slot="skeleton" className={cn('animate-pulse rounded-md bg-gray-100', className)} {...props} />
}
