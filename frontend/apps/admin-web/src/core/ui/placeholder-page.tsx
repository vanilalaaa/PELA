import { useTranslation } from 'react-i18next'
import { PageHeader } from './page-header'

/** Trang trống của đợt 1: đúng tiêu đề, chờ dựng ở các đợt sau. */
export function PlaceholderPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation()
  return (
    <>
      <PageHeader title={t(titleKey)} />
      <p className="px-7 py-6 text-gray-500">{t('pages.placeholder')}</p>
    </>
  )
}
