import { useTranslation } from 'react-i18next'
import { formatNumber } from '@/core/format'
import { Tabs, TabsList, TabsTrigger } from '@/core/ui/tabs'
import type { ReportCounts, ReportGroup } from '../application/types'
import type { ReportTab } from './useReportsData'

/** Hai tab lớn: Report người dùng và Báo lỗi ứng dụng (Admin.Moderation.Tabs). */
export function ReportTabs({ tab, onChange }: { tab: ReportTab; onChange: (tab: ReportTab) => void }) {
  const { t } = useTranslation()
  return (
    <div className="shrink-0 px-7 pt-5 pb-4">
      <Tabs value={tab} onValueChange={(v) => onChange(v as ReportTab)}>
        <TabsList aria-label={t('reports.tabs.label')}>
          <TabsTrigger value="user">{t('reports.tabs.user')}</TabsTrigger>
          <TabsTrigger value="app">{t('reports.tabs.app')}</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  )
}

/** Hai nhóm của mỗi tab: Chưa xử lý (n) và Đã xử lý (n); số đếm không phụ thuộc bộ lọc. */
export function ReportGroupSwitch({ group, counts, onChange }: { group: ReportGroup; counts: ReportCounts | undefined; onChange: (group: ReportGroup) => void }) {
  const { t } = useTranslation()
  const n = (value: number | undefined) => (value === undefined ? '–' : formatNumber(value))
  return (
    <Tabs value={group} onValueChange={(v) => onChange(v as ReportGroup)}>
      <TabsList aria-label={t('reports.groups.label')}>
        <TabsTrigger value="open">{t('reports.groups.open', { n: n(counts?.open) })}</TabsTrigger>
        <TabsTrigger value="closed">{t('reports.groups.closed', { n: n(counts?.closed) })}</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}
