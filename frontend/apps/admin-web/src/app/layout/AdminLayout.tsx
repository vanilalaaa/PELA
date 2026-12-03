import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useMatches } from 'react-router'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { usePageTitleStore } from '@/core/hooks/pageTitleOverride'
import { OfflineBanner } from '@/core/ui/offline-banner'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { isRouteHandle } from './routeHandle'

/**
 * Khung chung của mọi trang Admin: Sidebar 240 cố định, Topbar 64, vùng nội dung tự cuộn.
 * - document.title = "{Tiêu đề trang} · PELA Admin" (vi.json).
 * - Đổi route thì đưa focus về h1 của PageHeader; có liên kết "Bỏ qua tới nội dung chính" đầu trang.
 */
export function AdminLayout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const handle = useMatches().map((m) => m.handle).filter(isRouteHandle).at(-1)
  const override = usePageTitleStore((s) => s.title)
  const title = override ?? (handle ? t(handle.titleKey) : t('app.name'))
  const firstRender = useRef(true)

  useDocumentTitle(title)

  useEffect(() => {
    // Lần tải đầu giữ focus ở đầu trang để phím Tab gặp liên kết "Bỏ qua" trước.
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    document.querySelector<HTMLElement>('[data-page-title]')?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <div className="flex h-screen overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-blue-500 focus:px-4 focus:py-2 focus:font-bold focus:text-white"
        onClick={(e) => {
          e.preventDefault()
          const main = document.getElementById('main-content')
          main?.focus()
          main?.scrollIntoView?.()
        }}
      >
        {t('app.skipToContent')}
      </a>
      <Sidebar active={handle?.nav} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar section={handle?.nav} title={title} child={handle?.child} />
        <OfflineBanner />
        <main id="main-content" tabIndex={-1} aria-label={t('app.mainRegion')} className="flex min-h-0 flex-1 flex-col overflow-y-auto outline-none">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
