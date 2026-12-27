import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { useElementWidth } from '@/core/hooks/useElementWidth'
import { nearestIndex, niceMax, tickIndexes } from './chart-scale'

export interface LinePoint {
  key: string
  /** Nhãn trục ngang (vd. "30/09", "T11"). */
  label: string
  value: number | null
  /** Giá trị kỳ trước cùng vị trí; không có thì không vẽ đường kỳ trước. */
  previous?: number | null
}

export interface LineChartProps {
  /** Tên biểu đồ cho trình đọc màn hình. */
  label: string
  points: LinePoint[]
  /** Tên hai chuỗi cho chú thích và bảng ẩn. */
  seriesLabel: string
  previousLabel?: string
  /** Nội dung tooltip của điểm đang chọn. */
  tooltip: (point: LinePoint, index: number) => ReactNode
  /** Cùng nội dung tooltip dạng chữ, đọc cho trình đọc màn hình khi chuyển điểm bằng phím. */
  pointText: (point: LinePoint, index: number) => string
  formatValue: (value: number | null) => string
  /** Tiêu đề cột của bảng ẩn (vd. "Ngày"). */
  periodLabel: string
  height?: number
  /** Có vẽ vùng tô dưới đường kỳ này không. */
  area?: boolean
  /** Trần trục dọc cố định (vd. 5 cho điểm đánh giá); mặc định tự tính. */
  maxValue?: number
}

const PAD_X = 6
const PAD_TOP = 10
const MAX_TICKS = 7

/**
 * Biểu đồ đường tự vẽ bằng SVG (Figma Admin/ChartContainer Type=Line): kỳ này blue-500 kèm vùng blue-50, kỳ trước nét đứt
 * gray-300, chấm 9px. Co giãn theo khung (ResizeObserver). Rê chuột hoặc Tab vào rồi dùng mũi tên để chọn điểm; tooltip hiện
 * theo điểm đang chọn. Có bảng số liệu ẩn cho trình đọc màn hình. Màu lấy từ token qua class Tailwind.
 */
export function LineChart({ label, points, seriesLabel, previousLabel, tooltip, pointText, formatValue, periodLabel, height = 120, area = true, maxValue }: LineChartProps) {
  const id = useId()
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const hasPrevious = points.some((p) => p.previous !== undefined && p.previous !== null)
  const max = maxValue ?? niceMax(Math.max(0, ...points.flatMap((p) => [p.value ?? 0, p.previous ?? 0])))
  const innerW = Math.max(0, width - PAD_X * 2)
  const innerH = height - PAD_TOP
  const x = (i: number) => PAD_X + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW)
  const y = (v: number) => PAD_TOP + innerH - (Math.min(v, max) / max) * innerH

  const path = (pick: (p: LinePoint) => number | null | undefined) => {
    let d = ''
    let pen = false
    points.forEach((p, i) => {
      const v = pick(p)
      if (v === null || v === undefined) {
        pen = false
        return
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    })
    return d
  }
  const current = path((p) => p.value)
  const valued = points.map((p, i) => ({ p, i })).filter(({ p }) => p.value !== null)
  const areaPath =
    area && valued.length > 1
      ? `${current}L${x(valued[valued.length - 1]!.i).toFixed(1)},${(PAD_TOP + innerH).toFixed(1)}L${x(valued[0]!.i).toFixed(1)},${(PAD_TOP + innerH).toFixed(1)}Z`
      : ''

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') setActive(null)
  }
  const ticks = tickIndexes(points.length, MAX_TICKS)
  const activePoint = active === null ? null : points[active]

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        ref={ref}
        onPointerMove={(e) => setActive(nearestIndex(e.clientX - e.currentTarget.getBoundingClientRect().left - PAD_X, innerW, points.length))}
        onPointerLeave={() => setActive(null)}
        className="relative w-full rounded-md has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-blue-500/40"
        style={{ height }}
      >
        {/* Bàn phím: thanh trượt ẩn chọn điểm (mũi tên, Home, End), đọc nội dung điểm qua aria-valuetext. */}
        <input
          type="range"
          className="sr-only"
          aria-label={label}
          aria-describedby={`${id}-table`}
          min={0}
          max={Math.max(0, points.length - 1)}
          step={1}
          value={active ?? Math.max(0, points.length - 1)}
          aria-valuetext={points.length > 0 ? pointText(points[active ?? points.length - 1]!, active ?? points.length - 1) : undefined}
          onChange={(e) => setActive(Number(e.target.value))}
          onFocus={() => setActive((a) => a ?? points.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        />
        {width > 0 ? (
          <svg width={width} height={height} aria-hidden="true" className="block overflow-visible">
            {[0, 0.5, 1].map((t) => (
              <line key={t} x1={0} x2={width} y1={PAD_TOP + innerH * t} y2={PAD_TOP + innerH * t} className={cn('stroke-gray-200', t === 1 ? 'stroke-[1.5]' : '[stroke-dasharray:4_4]')} />
            ))}
            {areaPath ? <path d={areaPath} className="fill-blue-50" /> : null}
            {hasPrevious ? <path d={path((p) => p.previous)} className="fill-none stroke-gray-300 stroke-2 [stroke-dasharray:6_5]" /> : null}
            <path d={current} className="fill-none stroke-blue-500 stroke-[2.5]" strokeLinejoin="round" strokeLinecap="round" />
            {activePoint ? <line x1={x(active!)} x2={x(active!)} y1={PAD_TOP} y2={PAD_TOP + innerH} className="stroke-gray-300 [stroke-dasharray:3_3]" /> : null}
            {points.map((p, i) =>
              p.value === null ? null : (
                <circle key={p.key} cx={x(i)} cy={y(p.value)} r={i === active ? 6 : 4.5} className={cn('stroke-blue-500 stroke-2', i === active ? 'fill-blue-500' : 'fill-white')} />
              ),
            )}
          </svg>
        ) : null}
        {activePoint && width > 0 ? (
          <div
            role="tooltip"
            className="pointer-events-none absolute top-0 z-10 w-max max-w-64 -translate-x-1/2 -translate-y-full rounded-lg bg-gray-900 px-3 py-2 text-caption font-bold text-white shadow-lg"
            style={{ left: Math.min(Math.max(x(active!), 80), width - 80) }}
          >
            {tooltip(activePoint, active!)}
          </div>
        ) : null}
      </div>
      <div aria-hidden="true" className="relative h-3.5 w-full text-label font-bold text-gray-400">
        {ticks.map((i) => (
          <span key={points[i]!.key} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: x(i) }}>
            {points[i]!.label}
          </span>
        ))}
      </div>
      <table id={`${id}-table`} className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">{periodLabel}</th>
            <th scope="col">{seriesLabel}</th>
            {hasPrevious && previousLabel ? <th scope="col">{previousLabel}</th> : null}
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.key}>
              <th scope="row">{p.label}</th>
              <td>{formatValue(p.value)}</td>
              {hasPrevious && previousLabel ? <td>{formatValue(p.previous ?? null)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
