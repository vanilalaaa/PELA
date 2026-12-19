import { useTranslation } from 'react-i18next'
import { Badge } from '@/core/ui/badge'
import type { WritingItemStatus } from '../application/writingTypes'

/** Huy hiệu trạng thái đề Writing (Đang dùng / Đã ngừng), dùng chung cho danh sách và trang chi tiết. */
export function WritingStatusBadge({ status }: { status: WritingItemStatus }) {
  const { t } = useTranslation()
  return <Badge tone={status === 'active' ? 'success' : 'neutral'}>{t(`writing.list.status.${status}`)}</Badge>
}
