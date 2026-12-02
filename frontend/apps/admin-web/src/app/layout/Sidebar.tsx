import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { cn } from '@/core/ui/lib/cn'
import { NAV_ITEMS } from './navItems'
import type { NavKey } from './routeHandle'

/** Sidebar 240 (Figma Admin/Sidebar 976:57309): nền blue-50, nhãn nhóm, mục cao 44; mục đang mở nền blue-500. */
export function Sidebar({ active }: { active: NavKey | undefined }) {
  const { t } = useTranslation()
  return (
    <aside className="flex h-full w-sidebar shrink-0 flex-col gap-6 border-r border-gray-200 bg-blue-50 px-3.5 py-5">
      <div className="flex items-center gap-2.5 px-2">
        <span className="font-display text-[2rem] leading-none font-extrabold tracking-wide text-blue-700">{t('app.logo')}</span>
        <span className="rounded-full border-[1.5px] border-blue-300 px-2 py-0.5 text-label font-extrabold tracking-label text-blue-700">
          {t('app.adminChip')}
        </span>
      </div>
      <nav aria-label={t('nav.label')} className="flex flex-col gap-1">
        <p className="px-3 pb-1.5 text-label font-extrabold tracking-label text-gray-500">{t('nav.group')}</p>
        {NAV_ITEMS.map(({ key, to, icon: Icon }) => {
          const isActive = key === active
          return (
            <Link
              key={key}
              to={to}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex h-11 items-center gap-3 rounded-lg px-3 font-bold',
                isActive ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-blue-100',
              )}
            >
              <Icon aria-hidden="true" size={20} weight="bold" />
              {t(`nav.${key}`)}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
