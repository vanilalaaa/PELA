import type { ReactNode } from 'react'

/**
 * Đầu trang cố định khi cuộn (UI-4, ADMIN-FLOW-18): tiêu đề h1, mô tả và vùng nút hành động.
 * h1 nhận focus khi đổi route (AdminLayout), nên có tabIndex -1 và data-page-title.
 */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="sticky top-0 z-30 flex shrink-0 items-start justify-between gap-4 border-b border-gray-200 bg-white px-7 pt-6 pb-4">
      <div className="min-w-0">
        <h1 data-page-title tabIndex={-1} className="font-display text-title font-bold text-gray-900 outline-none">
          {title}
        </h1>
        {description ? <p className="mt-1 text-gray-700">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-3">{actions}</div> : null}
    </div>
  )
}
