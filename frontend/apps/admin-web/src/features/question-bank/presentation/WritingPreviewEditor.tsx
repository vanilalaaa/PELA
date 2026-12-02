import { useTranslation } from 'react-i18next'
import type { WritingJob, WritingOptions } from '../application/writingTypes'

/** Bản xem trước theo thẻ đề (UC-19). Chỗ giữ tạm: thẻ và sửa tại chỗ dựng ở commit kế tiếp. */
export function WritingPreviewEditor({ job }: { job: WritingJob; options: WritingOptions }) {
  const { t } = useTranslation()
  return <p className="px-7 py-6 text-gray-700">{t('writing.preview.count', { count: job.items.length })}</p>
}
