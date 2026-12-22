import { useTranslation } from 'react-i18next'
import { cn } from '@/core/ui/lib/cn'
import type { AdminAccount } from '../application/types'

const TONE: Record<AdminAccount['status'], string> = {
  active: 'text-success-fg',
  suspended: 'text-coral-700',
  pending_deletion: 'text-amber-700',
  deleted: 'text-gray-500',
}

/** Trạng thái Admin: chữ màu semantic không nền (Figma Admin/StatusTag); nhãn đúng `status` server trả. */
export function AdminStatusText({ status, className }: { status: AdminAccount['status']; className?: string }) {
  const { t } = useTranslation()
  return <span className={cn('font-extrabold whitespace-nowrap', TONE[status], className)}>{t(`admins.status.${status}`)}</span>
}
