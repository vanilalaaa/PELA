import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

/** Trạng thái rỗng (không có dữ liệu, không có kết quả, 403, 404): icon, tiêu đề, mô tả và một hành động tùy chọn. */
export function EmptyState({ icon: IconComponent, title, description, action }: { icon?: Icon; title: string; description?: string; action?: ReactNode }) {
  return (
    <div data-slot="empty-state" className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      {IconComponent ? (
        <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-blue-50 text-blue-500">
          <IconComponent size={32} weight="bold" />
        </span>
      ) : null}
      <h2 className="font-display text-heading font-bold text-gray-900">{title}</h2>
      {description ? <p className="max-w-md text-gray-700">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
