import { CaretRight, SignOut, User } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { useSession } from '@/app/session/sessionStore'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/core/ui/dropdown-menu'
import { avatarInitial } from '@/core/ui/lib/initials'
import type { NavKey } from './routeHandle'

/** Topbar 64 (Figma Admin/Topbar 976:57416): breadcrumb bên trái; avatar + tên mở menu "Hồ sơ của tôi" / "Đăng xuất". */
export function Topbar({ section, title, child = false }: { section: NavKey | undefined; title: string; child?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const me = useSession((s) => s.me)
  const signOut = useSession((s) => s.signOut)
  const sectionLabel = section ? t(`nav.${section}`) : null
  const name = me?.fullName ?? t('topbar.anonymous')

  return (
    <header className="flex h-topbar shrink-0 items-center gap-4 border-b border-gray-200 bg-white px-7">
      {/* Trang cấp một không hiện đường dẫn (tránh lặp tiêu đề); trang con hiện "Mục cha › Trang con". */}
      {child && sectionLabel ? (
        <nav aria-label={t('topbar.breadcrumb')}>
          <ol className="flex items-center gap-2 text-[0.8125rem] leading-[1.125rem] font-bold">
            <li className="text-gray-500">{sectionLabel}</li>
            <li aria-hidden="true">
              <CaretRight size={12} weight="bold" className="text-gray-400" />
            </li>
            <li aria-current="page" className="text-gray-900">
              {title}
            </li>
          </ol>
        </nav>
      ) : null}
      <div className="flex-1" />
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t('topbar.userMenu')}
          className="flex cursor-pointer items-center gap-2.5 rounded-full py-1 pr-2.5 pl-1 hover:bg-blue-50"
        >
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-full bg-blue-100 font-display text-body font-extrabold text-blue-700"
          >
            {avatarInitial(me?.fullName)}
          </span>
          <span className="flex flex-col items-start text-left">
            <span className="text-body leading-[1.125rem] font-bold text-gray-900">{name}</span>
            <span className="text-caption leading-4 font-semibold text-gray-500">{t('topbar.roleAdmin')}</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem asChild>
            <Link to="/profile">
              <User aria-hidden="true" size={20} weight="bold" />
              {t('topbar.myProfile')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              signOut()
              void navigate('/login')
            }}
          >
            <SignOut aria-hidden="true" size={20} weight="bold" />
            {t('topbar.logout')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
