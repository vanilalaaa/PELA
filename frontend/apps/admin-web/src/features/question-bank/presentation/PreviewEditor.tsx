import { useTranslation } from 'react-i18next'
import type { ImportJob, ListeningOptions } from '../application/types'

/** Bản xem trước theo bài nghe (dựng ở commit sau). */
export function PreviewEditor({ job }: { job: ImportJob; options: ListeningOptions }) {
  const { t } = useTranslation()
  return <p className="px-7 py-6 text-gray-500">{t('listening.steps.preview')}: {job.clips.length}</p>
}
