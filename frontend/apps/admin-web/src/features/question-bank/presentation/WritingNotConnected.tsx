import { useTranslation } from 'react-i18next'
import { InlineAlert } from '@/core/ui/inline-alert'

/** Chạy API thật mà openapi chưa có endpoint Writing (API-34…API-37): không có dữ liệu mock, không có nút thêm. */
export function WritingNotConnected() {
  const { t } = useTranslation()
  return (
    <div className="px-7 py-6">
      <InlineAlert tone="info">
        <p className="font-extrabold">{t('writing.notConnected')}</p>
        <p>{t('writing.notConnectedBody')}</p>
      </InlineAlert>
    </div>
  )
}
