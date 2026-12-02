import { MagnifyingGlass } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/core/ui/button'
import { EmptyState } from '@/core/ui/empty-state'

/** 404: không tìm thấy trang. */
export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={MagnifyingGlass}
      title={t('errors.notFound.title')}
      description={t('errors.notFound.description')}
      action={
        <Button asChild>
          <Link to="/">{t('common.backHome')}</Link>
        </Button>
      }
    />
  )
}
