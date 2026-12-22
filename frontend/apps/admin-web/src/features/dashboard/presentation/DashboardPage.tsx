import { ArrowRight, ArrowUpRight, CaretRight, CheckSquare, Star, UsersThree, type Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { useSession } from '@/app/session/sessionStore'
import { formatDate, formatNumber, formatTime } from '@/core/format'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { useLastSuccess } from '@/core/hooks/useLastSuccess'
import { ActionTag } from '@/core/ui/action-tag'
import { Avatar } from '@/core/ui/avatar'
import { BarChart } from '@/core/ui/charts/bar-chart'
import { LineChart } from '@/core/ui/charts/line-chart'
import { ErrorState } from '@/core/ui/error-state'
import { InlineAlert } from '@/core/ui/inline-alert'
import { PeriodTabs } from '@/core/ui/period-tabs'
import { Skeleton } from '@/core/ui/skeleton'
import { useTargetText } from '@/core/ui/use-target-text'
import { formatSigned, greetingName, isAllZero, pairSeries, percentChange } from '../application/dashboardStats'
import { dayMonth, fullDate, periodParts } from '../application/periodLabels'
import { periodView } from '../application/periodView'
import { DASHBOARD_RANGES, type DashboardData, type DashboardRange } from '../application/types'
import { useDashboard } from './useDashboardData'
import { ChangePill } from './ChangePill'

const RECENT_SHOWN = 5

/**
 * Trang chủ (UC-20, Figma 976:57308): lời chào, 3 thẻ số liệu (bấm được), hai biểu đồ theo kỳ Tuần/Tháng/Năm (`?range=`),
 * hoạt động gần đây dẫn sang Nhật ký có tô sáng. Phần so sánh kỳ trước (API-71) chỉ hiện khi server trả.
 * Đổi kỳ mà lỗi: giữ số liệu đã có, chỉ khung biểu đồ báo lỗi kèm Thử lại; bộ chọn kỳ vẫn dùng được.
 */
export function DashboardPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('pages.dashboard'))
  const [params, setParams] = useSearchParams()
  const range: DashboardRange = DASHBOARD_RANGES.find((r) => r === params.get('range')) ?? 'week'
  const me = useSession((s) => s.me)
  const query = useDashboard(range)
  const shown = useLastSuccess(query.data, query.dataUpdatedAt, query.isPlaceholderData)
  const data = shown.data
  const name = greetingName(me?.fullName)
  const view = periodView(range, data?.range ?? null, { isFetching: query.isFetching, isError: query.isError })

  const setRange = (next: DashboardRange) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev)
      if (next === 'week') out.delete('range')
      else out.set('range', next)
      return out
    })

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className="flex flex-col gap-4.5 px-7 py-6">
        <header className="flex flex-col gap-1">
          <h1 data-page-title tabIndex={-1} className="font-display text-title font-bold text-gray-900 outline-none">
            {name ? t('dashboard.greeting', { name }) : t('pages.dashboard')}
          </h1>
          {shown.at && data ? (
            <p className="font-semibold text-gray-500">{t('dashboard.updatedAt', { time: formatTime(shown.at), date: formatDate(shown.at) })}</p>
          ) : null}
        </header>

        {query.isError && !data ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : !data ? (
          <DashboardSkeleton />
        ) : (
          <div className={view.pendingRange !== null ? 'flex flex-col gap-4.5 opacity-60 transition-opacity' : 'flex flex-col gap-4.5'} aria-busy={query.isFetching}>
            {data.pendingAuthSync > 0 ? <InlineAlert>{t('dashboard.authSync', { count: data.pendingAuthSync })}</InlineAlert> : null}
            <StatCards data={data} />
            <ChartsHeader data={data} selected={range} pending={view.pendingRange} failed={view.failedRange !== null} onRange={setRange} />
            {view.failedRange !== null ? (
              <section aria-label={t('dashboard.charts.title')} className="rounded-2xl border border-gray-300 bg-white shadow-sm">
                <ErrorState className="py-8" onRetry={() => void query.refetch()} />
              </section>
            ) : (
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,26rem)] gap-4.5 max-[1279px]:grid-cols-1">
                <NewLearnersCard data={data} />
                <LevelsCard data={data} />
              </div>
            )}
            <RecentActivity data={data} />
          </div>
        )}
      </div>
    </div>
  )
}

function DashboardSkeleton() {
  const { t } = useTranslation()
  return (
    <output aria-label={t('common.loading')} className="flex flex-col gap-4.5">
      <div className="grid grid-cols-3 gap-4.5">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-60 rounded-2xl" />
      <Skeleton className="h-56 rounded-2xl" />
    </output>
  )
}

function StatCard({ to, icon: IconC, title, value, footer }: { to: string; icon: Icon; title: string; value: ReactNode; footer: ReactNode }) {
  return (
    <Link
      to={to}
      className="flex min-w-0 flex-col gap-1 rounded-2xl border border-gray-300 bg-white px-4.5 py-4 shadow-sm transition-colors hover:border-blue-300 hover:shadow-md focus-visible:ring-2 focus-visible:ring-blue-500/40 focus-visible:outline-none"
    >
      <span className="flex items-center gap-2 text-caption font-bold text-gray-500">
        <IconC aria-hidden="true" size={18} weight="bold" />
        {title}
        <ArrowUpRight aria-hidden="true" size={14} weight="bold" className="ml-auto" />
      </span>
      <span className="flex items-center gap-1.5 font-display text-title font-extrabold text-gray-900">{value}</span>
      <span className="flex min-h-6 items-center gap-2 text-caption font-bold text-gray-500">{footer}</span>
    </Link>
  )
}

function StatCards({ data }: { data: DashboardData }) {
  const { t } = useTranslation()
  const learnersChange = percentChange(data.totalLearners, data.previous?.totalLearners)
  const lessonsChange = percentChange(data.lessonsCompleted, data.previous?.lessonsCompleted)
  const vs = (change: number | null) =>
    change === null ? null : (
      <>
        <ChangePill value={change} />
        {t('dashboard.cards.vsLastMonth')}
      </>
    )
  return (
    <div className="grid grid-cols-3 gap-4.5">
      <StatCard to="/learners" icon={UsersThree} title={t('dashboard.cards.learners')} value={formatNumber(data.totalLearners)} footer={vs(learnersChange)} />
      <StatCard to="/learners" icon={CheckSquare} title={t('dashboard.cards.lessons')} value={formatNumber(data.lessonsCompleted)} footer={vs(lessonsChange)} />
      <StatCard
        to="/ratings"
        icon={Star}
        title={t('dashboard.cards.rating')}
        value={
          data.averageRating === null ? (
            t('common.dash')
          ) : (
            <>
              {formatNumber(data.averageRating, 1)}
              <Star aria-hidden="true" size={24} weight="fill" className="text-amber-500" />
            </>
          )
        }
        footer={data.ratingCount === 0 ? t('dashboard.cards.noRating') : t('dashboard.cards.ratingCount', { count: data.ratingCount, formatted: formatNumber(data.ratingCount) })}
      />
    </div>
  )
}

function rangeText(range: DashboardRange, from: string, to: string, t: (k: string, o?: Record<string, unknown>) => string): string {
  return range === 'year'
    ? t('dashboard.charts.rangeMonths', { label: t(`dashboard.range.${range}`), from: `${String(periodParts(from).month).padStart(2, '0')}/${periodParts(from).year}`, to: `${String(periodParts(to).month).padStart(2, '0')}/${periodParts(to).year}` })
    : t('dashboard.charts.rangeDays', { label: t(`dashboard.range.${range}`), from: dayMonth(from), to: fullDate(to) })
}

/**
 * Dòng khoảng ngày và "so với …" theo kỳ của dữ liệu đang hiện (`data.range`), không theo kỳ vừa chọn đang tải.
 * Kỳ vừa chọn tải lỗi (`failed`): bỏ dòng này vì biểu đồ không hiện.
 */
function ChartsHeader({
  data,
  selected,
  pending,
  failed,
  onRange,
}: {
  data: DashboardData
  selected: DashboardRange
  pending: DashboardRange | null
  failed: boolean
  onRange: (r: DashboardRange) => void
}) {
  const { t } = useTranslation()
  const range = data.range
  const prev = data.previous?.newLearnerSeries
  const compare =
    prev && prev.length > 0
      ? range === 'year'
        ? t('dashboard.charts.compareMonths', { from: `${String(periodParts(prev[0]!.period).month).padStart(2, '0')}/${periodParts(prev[0]!.period).year}`, to: `${String(periodParts(prev[prev.length - 1]!.period).month).padStart(2, '0')}/${periodParts(prev[prev.length - 1]!.period).year}` })
        : t('dashboard.charts.compareDays', { from: dayMonth(prev[0]!.period), to: dayMonth(prev[prev.length - 1]!.period) })
      : null
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="font-display text-heading font-bold text-gray-900">{t('dashboard.charts.title')}</h2>
      {failed ? null : (
        <p className="text-caption font-semibold text-gray-500">
          {rangeText(range, data.from, data.to, t)}
          {compare ? ` · ${compare}` : ''}
        </p>
      )}
      <div className="ml-auto">
        <PeriodTabs label={t('dashboard.charts.periodLabel')} value={selected} pendingValue={pending} onChange={onRange} options={DASHBOARD_RANGES.map((r) => ({ value: r, label: t(`dashboard.periods.${r}`) }))} />
      </div>
    </div>
  )
}

/** Nhãn trục: ngày dd/mm (tuần, tháng) hoặc "T11" (năm); tooltip có thêm thứ (tuần, tháng) hoặc "Tháng 11/2025" (năm). */
function useAxisLabels(range: DashboardRange) {
  const { t } = useTranslation()
  return {
    tick: (period: string) => (range === 'year' ? t('dashboard.monthShort', { month: periodParts(period).month }) : dayMonth(period)),
    long: (period: string) => {
      const p = periodParts(period)
      return range === 'year' ? t('dashboard.monthLong', { month: p.month, year: p.year }) : `${t(`dashboard.weekday.${p.weekday}`)}, ${dayMonth(period)}`
    },
  }
}

function NewLearnersCard({ data }: { data: DashboardData }) {
  const { t } = useTranslation()
  const axis = useAxisLabels(data.range)
  const rows = pairSeries(data.newLearnerSeries, data.previous?.newLearnerSeries ?? null)
  const hasPrev = data.previous !== null
  const change = hasPrev ? percentChange(data.newLearners, data.previous!.newLearners) : null
  const rangeLabel = t(`dashboard.range.${data.range}`)
  const prevLabel = t(`dashboard.previousRange.${data.range}`)
  const empty = isAllZero(rows.flatMap((r) => [r.current, r.previous ?? 0]))
  const pointText = (i: number) => {
    const r = rows[i]!
    const cur = t('dashboard.charts.tooltipCurrent', { range: rangeLabel, count: r.current })
    if (!hasPrev || r.previous === null) return `${axis.long(r.period)}. ${cur}`
    const prevPeriod = data.previous!.newLearnerSeries[i]!.period
    const pct = percentChange(r.current, r.previous)
    return `${axis.long(r.period)}. ${cur}. ${t('dashboard.charts.tooltipPrevious', { range: prevLabel, date: axis.long(prevPeriod), count: r.previous })}${pct === null ? '' : ` · ${formatSigned(pct)}%`}`
  }
  return (
    <section aria-labelledby="chart-new-learners" className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-gray-300 bg-white px-6 pt-4 pb-3.5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="chart-new-learners" className="font-display text-heading font-bold text-gray-900">
          {t('dashboard.charts.newLearners')}
        </h3>
        <span className="ml-auto rounded-full bg-gray-100 px-2.5 py-1 text-caption font-bold text-gray-500">{t('dashboard.charts.newLearnersCount', { count: data.newLearners, range: rangeLabel })}</span>
        {change !== null ? <ChangePill value={change} suffix={t('dashboard.charts.vsPrevious', { range: prevLabel })} /> : null}
      </div>
      {empty ? (
        <p className="py-10 text-center text-gray-500">{t('dashboard.charts.newLearnersEmpty')}</p>
      ) : (
        <LineChart
          label={t('dashboard.charts.newLearners')}
          periodLabel={t('dashboard.charts.period')}
          seriesLabel={rangeLabel}
          previousLabel={hasPrev ? prevLabel : undefined}
          points={rows.map((r) => ({ key: r.period, label: axis.tick(r.period), value: r.current, previous: hasPrev ? r.previous : undefined }))}
          formatValue={(v) => (v === null ? t('common.dash') : formatNumber(v))}
          pointText={(_p, i) => pointText(i)}
          tooltip={(_p, i) => {
            const r = rows[i]!
            return (
              <span className="flex flex-col gap-0.5">
                <span>{axis.long(r.period)}</span>
                <span>{t('dashboard.charts.tooltipCurrent', { range: rangeLabel, count: r.current })}</span>
                {hasPrev && r.previous !== null ? (
                  <span className="text-gray-300">
                    {t('dashboard.charts.tooltipPrevious', { range: prevLabel, date: axis.long(data.previous!.newLearnerSeries[i]!.period), count: r.previous })}
                    {percentChange(r.current, r.previous) === null ? '' : ` · ${formatSigned(percentChange(r.current, r.previous)!)}%`}
                  </span>
                ) : null}
              </span>
            )
          }}
        />
      )}
      <div className="flex flex-wrap items-center gap-4 text-caption font-bold text-gray-500">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-1 w-3 rounded-full bg-blue-500" />
          {rangeLabel}
        </span>
        {hasPrev ? (
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1 w-3 rounded-full bg-gray-300" />
            {prevLabel}
          </span>
        ) : null}
        {empty ? null : <span className="ml-auto font-semibold text-gray-400">{t('dashboard.charts.hint')}</span>}
      </div>
    </section>
  )
}

function LevelsCard({ data }: { data: DashboardData }) {
  const { t } = useTranslation()
  const empty = isAllZero(data.learnersByLevel.map((b) => b.count))
  const label = (level: string) => t('dashboard.levels.label', { level, rank: t(`dashboard.levels.rank.${level}`) })
  return (
    <section aria-labelledby="chart-levels" className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-gray-300 bg-white px-6 pt-4 pb-3.5 shadow-sm">
      <div className="flex flex-col gap-0.5">
        <h3 id="chart-levels" className="font-display text-heading font-bold text-gray-900">
          {t('dashboard.levels.title')}
        </h3>
        <p className="text-caption font-semibold text-gray-500">{t('dashboard.levels.note')}</p>
      </div>
      {empty ? (
        <p className="py-10 text-center text-gray-500">{t('dashboard.levels.empty')}</p>
      ) : (
        <BarChart
          label={t('dashboard.levels.title')}
          categoryLabel={t('dashboard.levels.category')}
          seriesLabel={t('dashboard.levels.series')}
          bars={data.learnersByLevel.map((b) => ({ key: b.level, label: label(b.level), value: b.count }))}
          formatValue={(v) => formatNumber(v)}
          barText={(b) => `${b.label}: ${t('dashboard.levels.people', { count: b.value, formatted: formatNumber(b.value) })}`}
          tooltip={(b) => (
            <span className="flex flex-col gap-0.5">
              <span>{b.label}</span>
              <span>{t('dashboard.levels.people', { count: b.value, formatted: formatNumber(b.value) })}</span>
            </span>
          )}
        />
      )}
      {data.unassignedLearners > 0 ? <p className="text-caption font-semibold text-gray-500">{t('dashboard.levels.unassigned', { count: data.unassignedLearners, formatted: formatNumber(data.unassignedLearners) })}</p> : null}
    </section>
  )
}

function RecentActivity({ data }: { data: DashboardData }) {
  const { t } = useTranslation()
  const targetText = useTargetText()
  const rows = data.recentActivity.slice(0, RECENT_SHOWN)
  return (
    <section aria-labelledby="recent-activity" className="flex flex-col overflow-hidden rounded-2xl border border-gray-300 bg-white shadow-sm">
      <div className="flex items-center px-5 pt-3.5 pb-2">
        <h2 id="recent-activity" className="font-display text-heading font-bold text-gray-900">
          {t('dashboard.recent.title')}
        </h2>
        <Link to="/activity-log" className="ml-auto flex items-center gap-1 text-caption font-extrabold text-blue-700 hover:underline">
          {t('dashboard.recent.viewAll')}
          <ArrowRight aria-hidden="true" size={16} weight="bold" />
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-gray-100 px-5 py-6 text-gray-500">{t('dashboard.recent.empty')}</p>
      ) : (
        <ul>
          {rows.map((e) => {
            const time = `${formatDate(e.actedAt)} ${formatTime(e.actedAt)}`
            const admin = e.adminName ?? t('activity.unknownAdmin')
            return (
              <li key={e.logId} className="border-t border-gray-100">
                <Link
                  to={`/activity-log?highlight=${e.logId}`}
                  aria-label={t('dashboard.recent.open', { time, admin })}
                  className="grid h-10.5 grid-cols-[9.5rem_minmax(0,1fr)_9.5rem_minmax(0,1fr)_1rem] items-center gap-2 px-3 hover:bg-blue-50 focus-visible:bg-blue-50 focus-visible:outline-none"
                >
                  <span className="text-caption font-semibold text-gray-500">{time}</span>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={e.adminName} className="size-8" />
                    <span className="truncate font-bold text-gray-900">{admin}</span>
                  </span>
                  <ActionTag actionType={e.actionType} />
                  <span className="truncate font-semibold text-gray-700">{targetText(e)}</span>
                  <CaretRight aria-hidden="true" size={16} weight="bold" className="text-gray-400" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
