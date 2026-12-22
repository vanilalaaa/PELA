import { useTranslation } from 'react-i18next'
import { actionGroupOf, type ActionGroup } from '@/core/application/adminActivity'
import { cn } from './lib/cn'

/** Màu chữ theo nhóm hành động (Figma Admin/StatusTag: chữ màu semantic, không nền). */
const TONE: Record<ActionGroup, string> = {
  create: 'text-gray-700',
  update: 'text-lilac-700',
  delete: 'text-coral-700',
  publish: 'text-success-fg',
  retire: 'text-amber-700',
  suspend: 'text-coral-700',
  unsuspend: 'text-success-fg',
  ignoreReport: 'text-gray-700',
  resolveReport: 'text-success-fg',
}

/** Nhãn nhóm hành động của một `actionType`, tô màu theo nhóm; loại chưa biết hiện nguyên chuỗi, màu trung tính. */
export function ActionTag({ actionType, className }: { actionType: string; className?: string }) {
  const { t } = useTranslation()
  const group = actionGroupOf(actionType)
  return (
    <span data-group={group ?? 'unknown'} className={cn('text-body font-extrabold whitespace-nowrap', group ? TONE[group] : 'text-gray-700', className)}>
      {group ? t(`activity.group.${group}`) : actionType}
    </span>
  )
}
