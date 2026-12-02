import { WifiSlash } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { useOnlineStatus } from '@/core/hooks/useOnlineStatus'

/** Banner mất kết nối (ADMIN-FLOW-8). `forceOffline` chỉ để demo ở /dev. */
export function OfflineBanner({ forceOffline = false }: { forceOffline?: boolean }) {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  if (online && !forceOffline) return null
  return (
    <output className="flex items-center gap-3 border-b border-coral-500 bg-coral-100 px-7 py-2.5 font-bold text-coral-700">
      <WifiSlash aria-hidden="true" size={20} weight="bold" />
      {t('state.offline.message')}
    </output>
  )
}
