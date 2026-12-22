import { ArrowLeft, Star } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { useUseCases } from '@/app/useCases'
import { formatDate, formatNumber } from '@/core/format'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { useLastSuccess } from '@/core/hooks/useLastSuccess'
import { COMPACT_QUERY, useMediaQuery } from '@/core/hooks/useMediaQuery'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Avatar } from '@/core/ui/avatar'
import { LineChart } from '@/core/ui/charts/line-chart'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { EmptyState } from '@/core/ui/empty-state'
import { ErrorState } from '@/core/ui/error-state'
import { cn } from '@/core/ui/lib/cn'
import { PeriodTabs } from '@/core/ui/period-tabs'
import { Skeleton } from '@/core/ui/skeleton'
import { filledStars, isAllZero, starDistribution } from '../application/dashboardStats'
import { dayMonth, periodParts } from '../application/periodLabels'
import { periodView, ratingsFailure } from '../application/periodView'
import { RATING_RANGES, type AppRating, type RatingRange, type RatingsPage as RatingsData } from '../application/types'
import { useAppRatings } from './useDashboardData'

/** Chiều cao biểu đồ điểm trung bình: Figma 1440 và bản gọn ở ≤ 1366px. */
const TREND_HEIGHT = 100
const COMPACT_TREND_HEIGHT = 64

const STAR_VALUES = ['1', '2', '3', '4', '5'] as const
/** Khai báo URL: hằng số ngoài component. Lọc số sao (API-72) chỉ hiện khi server hỗ trợ; kỳ của biểu đồ nằm ở `?range=`. */
const SCHEMA: TableUrlSchema = { selects: { stars: STAR_VALUES } }

function Stars({ value, size = 16, label }: { value: number; size?: number; label: string }) {
  return (
    <span className="flex items-center gap-0.5">
      <span className="sr-only">{label}</span>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden="true" size={size} weight="fill" className={i <= value ? 'text-amber-500' : 'text-gray-200'} />
      ))}
    </span>
  )
}

/**
 * Đánh giá app (UC-20 A1, Figma 976:57643): điểm trung bình, phân bố số sao, trung bình theo thời gian (SRS; Figma chưa có,
 * GAP-122), danh sách đánh giá mới nhất trước. Lọc số sao, kỳ Tuần, cột Học viên chỉ có khi server hỗ trợ (API-72).
 * Lần tải sau lỗi thì giữ dữ liệu đã có: lỗi khi đổi trang/lọc chỉ báo ở khung bảng, lỗi khi đổi kỳ chỉ báo ở khung biểu đồ.
 */
export function RatingsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('pages.ratings'))
  const { appRatings } = useUseCases()
  const caps = appRatings.capabilities
  const [params, setParams] = useSearchParams()
  const ranges = RATING_RANGES.filter((r) => r !== 'week' || caps.weekRange)
  const range: RatingRange = ranges.find((r) => r === params.get('range')) ?? 'month'
  const url = useTableUrlState(SCHEMA)
  const stars = caps.starsFilter && url.state.selects.stars ? Number(url.state.selects.stars) : null
  const query = useMemo(() => ({ range, stars, page: url.state.page, pageSize: url.state.pageSize }), [range, stars, url.state.page, url.state.pageSize])
  const result = useAppRatings(query)
  const data = useLastSuccess(result.data, result.dataUpdatedAt, result.isPlaceholderData).data
  const rows = useMemo(() => data?.items ?? [], [data])
  const fetchState = { isFetching: result.isFetching, isError: result.isError }
  const view = periodView(range, data?.range ?? null, fetchState)
  const failure = ratingsFailure(range, data?.range ?? null, fetchState)
  const retry = () => void result.refetch()

  const setRange = (next: RatingRange) =>
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev)
        if (next === 'month') out.delete('range')
        else out.set('range', next)
        return out
      },
      { replace: true },
    )

  const columns: Column<AppRating>[] = [
    ...(caps.reviewer
      ? [
          {
            id: 'reviewer',
            header: t('ratings.cols.reviewer'),
            cell: (r: AppRating) => (
              <span className="flex items-center gap-2.5">
                <Avatar name={r.reviewer?.fullName} src={r.reviewer?.avatarUrl} className="size-8" />
                <span className="truncate font-bold text-gray-900">{r.reviewer ? r.reviewer.fullName : t('ratings.deletedReviewer')}</span>
              </span>
            ),
            truncate: true,
            width: '16rem',
            titleText: (r: AppRating) => r.reviewer?.fullName ?? '',
            pinned: 'left' as const,
          },
        ]
      : []),
    { id: 'stars', header: t('ratings.cols.stars'), cell: (r) => <Stars value={r.stars} label={t('ratings.starsAria', { count: r.stars })} />, width: '9rem' },
    {
      id: 'comment',
      header: t('ratings.cols.comment'),
      cell: (r) => (r.comment ? r.comment : <span className="text-gray-400">{t('common.dash')}</span>),
      truncate: true,
      titleText: (r) => r.comment ?? '',
    },
    { id: 'createdAt', header: t('ratings.cols.date'), cell: (r) => <span className="whitespace-nowrap text-gray-500">{formatDate(r.createdAt)}</span>, width: '10rem' },
  ]
  const status: 'loading' | 'error' | 'ready' = failure === 'all' || failure === 'list' ? 'error' : data ? 'ready' : 'loading'

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-4.5 px-7 pt-6 compact:gap-3 compact:pt-4">
        <div className="flex items-center gap-3">
          <Link to="/" aria-label={t('ratings.back')} className="flex size-10 items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100">
            <ArrowLeft aria-hidden="true" size={20} weight="bold" />
          </Link>
          <h1 data-page-title tabIndex={-1} className="font-display text-title font-bold text-gray-900 outline-none">
            {t('pages.ratings')}
          </h1>
        </div>
        {failure === 'all' ? null : !data ? (
          <output aria-label={t('common.loading')} className="grid grid-cols-[20rem_minmax(0,1fr)] gap-4.5">
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-40 rounded-2xl" />
          </output>
        ) : (
          <>
            <Summary data={data} />
            <TrendCard data={data} selected={range} pending={view.pendingRange} failed={failure === 'trend'} onRetry={retry} ranges={ranges} onRange={setRange} />
          </>
        )}
      </div>
      {/* Bảng theo chiều cao tự nhiên, cả trang cuộn (UI-4: 1366×768 vẫn thấy nhiều dòng). */}
      <div className="shrink-0">
        <DataTable
          caption={t('ratings.caption')}
          columns={columns}
          rows={rows}
          total={data?.total ?? 0}
          getRowId={(r) => r.ratingId}
          status={status}
          isFetching={result.isFetching && result.isPlaceholderData}
          onRetry={retry}
          url={url}
          emptyState={<EmptyState title={t('ratings.empty.title')} description={t('ratings.empty.body')} />}
          toolbar={
            caps.starsFilter ? (
              <DataTableToolbar
                url={url}
                selects={[{ key: 'stars', label: t('ratings.filters.stars'), allLabel: t('ratings.filters.allStars'), options: [...STAR_VALUES].reverse().map((v) => ({ value: v, label: t('ratings.filters.starsOption', { count: Number(v) }) })) }]}
              />
            ) : undefined
          }
        />
      </div>
    </div>
  )
}

function Summary({ data }: { data: RatingsData }) {
  const { t } = useTranslation()
  const dist = starDistribution(data.summary.distribution)
  const avg = data.summary.average
  return (
    <div className="grid grid-cols-[20rem_minmax(0,1fr)] gap-4.5">
      <section aria-labelledby="ratings-average" className="flex flex-col gap-1.5 rounded-2xl border border-gray-300 bg-white px-6 py-5 shadow-sm compact:py-3.5">
        <h2 id="ratings-average" className="text-label font-extrabold tracking-label text-gray-500 uppercase">
          {t('ratings.averageLabel')}
        </h2>
        <p className="font-display text-avatar-lg font-extrabold text-gray-900 compact:text-title">{avg === null ? t('common.dash') : formatNumber(avg, 1)}</p>
        <Stars value={filledStars(avg)} size={20} label={avg === null ? t('ratings.noRating') : t('ratings.averageAria', { value: formatNumber(avg, 1) })} />
        <p className="text-caption font-bold text-gray-500">{data.summary.count === 0 ? t('ratings.noRating') : t('ratings.count', { count: data.summary.count, formatted: formatNumber(data.summary.count) })}</p>
      </section>
      <section aria-labelledby="ratings-distribution" className="flex flex-col gap-2 rounded-2xl border border-gray-300 bg-white px-6 py-5 shadow-sm compact:py-3.5">
        <h2 id="ratings-distribution" className="font-display text-heading font-bold text-gray-900">
          {t('ratings.distribution')}
        </h2>
        <ul className="flex flex-col gap-1.5 compact:gap-1">
          {dist.map((d) => (
            <li key={d.stars} className="flex items-center gap-2.5" aria-label={t('ratings.distributionRow', { stars: d.stars, count: d.count, formatted: formatNumber(d.count) })}>
              <span aria-hidden="true" className="flex w-7 items-center gap-1 text-caption font-extrabold text-gray-700">
                {d.stars}
                <Star size={14} weight="fill" className="text-amber-500" />
              </span>
              <span aria-hidden="true" className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-100">
                <span className={cn('block h-full rounded-full bg-amber-500')} style={{ width: `${d.share * 100}%` }} />
              </span>
              <span aria-hidden="true" className="w-10 text-right text-caption font-bold text-gray-700">
                {formatNumber(d.count)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

/**
 * Trục và tooltip theo kỳ của dữ liệu xu hướng (`data.range`), không theo kỳ vừa chọn: trong lúc tải kỳ mới vẫn hiện biểu đồ
 * kỳ cũ, làm mờ, nút kỳ mới báo đang tải. Kỳ mới tải lỗi (`failed`): chỉ khung biểu đồ báo lỗi, bộ chọn kỳ vẫn dùng được.
 */
function TrendCard({
  data,
  selected,
  pending,
  failed,
  onRetry,
  ranges,
  onRange,
}: {
  data: RatingsData
  selected: RatingRange
  pending: RatingRange | null
  failed: boolean
  onRetry: () => void
  ranges: readonly RatingRange[]
  onRange: (r: RatingRange) => void
}) {
  const { t } = useTranslation()
  const range = data.range
  const label = (period: string) => (range === 'year' ? t('dashboard.monthShort', { month: periodParts(period).month }) : dayMonth(period))
  const long = (period: string) =>
    range === 'year' ? t('dashboard.monthLong', { month: periodParts(period).month, year: periodParts(period).year }) : range === 'month' ? t('ratings.weekOf', { date: dayMonth(period) }) : `${t(`dashboard.weekday.${periodParts(period).weekday}`)}, ${dayMonth(period)}`
  const pointText = (i: number) => {
    const p = data.trend[i]!
    return p.average === null ? `${long(p.period)}. ${t('ratings.trendNone')}` : `${long(p.period)}. ${t('ratings.trendTooltip', { average: formatNumber(p.average, 1), count: p.count })}`
  }
  const empty = isAllZero(data.trend.map((p) => p.count))
  const compact = useMediaQuery(COMPACT_QUERY)
  return (
    <section aria-labelledby="ratings-trend" className="flex flex-col gap-2.5 rounded-2xl border border-gray-300 bg-white px-6 pt-4 pb-3.5 shadow-sm compact:gap-1.5 compact:pt-3 compact:pb-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="ratings-trend" className="font-display text-heading font-bold text-gray-900">
          {t('ratings.trendTitle')}
        </h2>
        <div className="ml-auto">
          <PeriodTabs label={t('ratings.periodLabel')} value={selected} pendingValue={pending} onChange={onRange} options={ranges.map((r) => ({ value: r, label: t(`dashboard.periods.${r}`) }))} />
        </div>
      </div>
      <div aria-busy={pending !== null} className={cn(pending !== null && 'opacity-60 transition-opacity')}>
        {failed ? (
          <ErrorState className="py-4" onRetry={onRetry} />
        ) : empty ? (
          <p className="py-8 text-center text-gray-500 compact:py-5">{t('ratings.trendEmpty')}</p>
        ) : (
          <LineChart
            label={t('ratings.trendTitle')}
            periodLabel={t('dashboard.charts.period')}
            seriesLabel={t('ratings.trendSeries')}
            points={data.trend.map((p) => ({ key: p.period, label: label(p.period), value: p.average }))}
            maxValue={5}
            area={false}
            height={compact ? COMPACT_TREND_HEIGHT : TREND_HEIGHT}
            formatValue={(v) => (v === null ? t('common.dash') : formatNumber(v, 1))}
            pointText={(_p, i) => pointText(i)}
            tooltip={(_p, i) => pointText(i)}
          />
        )}
      </div>
    </section>
  )
}

