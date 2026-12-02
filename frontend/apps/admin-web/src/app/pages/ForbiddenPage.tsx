import { LockKey } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/core/ui/button'
import { EmptyState } from '@/core/ui/empty-state'

/** 403: không có quyền (UC-15 E2: tài khoản người học vào portal; UC-17 E1). */
export function ForbiddenPage() {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={LockKey}
      title={t('errors.forbidden.title')}
      description={t('errors.forbidden.description')}
      action={
        <Button asChild>
          <Link to="/">{t('common.backHome')}</Link>
        </Button>
      }
    />
  )
}
