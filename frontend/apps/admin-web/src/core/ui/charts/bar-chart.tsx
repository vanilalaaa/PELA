import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../lib/cn'

export interface Bar {
  key: string
  label: string
  value: number
  /** Cột thứ hai (kỳ trước); không có thì chỉ một nhóm cột. */
  previous?: number
}

export interface BarChartProps {
  label: string
  bars: Bar[]
  seriesLabel: string
  previousLabel?: string
  tooltip: (bar: Bar, index: number) => ReactNode
  /** Cùng nội dung tooltip dạng chữ cho trình đọc màn hình. */
  barText: (bar: Bar, index: number) => string
  formatValue: (value: number) => string
  categoryLabel: string
  height?: number
}

/**
 * Biểu đồ cột (Figma Admin/ChartContainer Type=Bar): một nhóm cột blue-500, hoặc cặp cột kỳ trước gray-200 / kỳ này blue-500,
 * số trên đỉnh. Cột vẽ bằng khối co giãn theo khung. Rê chuột hoặc Tab rồi dùng mũi tên để chọn cột; có bảng ẩn.
 */
export function BarChart({ label, bars, seriesLabel, previousLabel, tooltip, barText, formatValue, categoryLabel, height = 120 }: BarChartProps) {
  const id = useId()
  const [active, setActive] = useState<number | null>(null)
  const paired = bars.some((b) => b.previous !== undefined)
  const max = Math.max(1, ...bars.flatMap((b) => [b.value, b.previous ?? 0]))
  const pct = (v: number) => `${Math.max(v > 0 ? 2 : 0, (v / max) * 100)}%`

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') setActive(null)
  }
  const column = (v: number, tone: 'current' | 'previous') => (
    <div className="flex h-full w-6.5 flex-col items-center justify-end gap-0.5">
      <span className={cn('text-label font-extrabold', tone === 'current' ? 'text-blue-700' : 'text-gray-500')}>{formatValue(v)}</span>
      <div className={cn('w-full rounded-t-sm', tone === 'current' ? 'bg-blue-500' : 'bg-gray-200')} style={{ height: pct(v) }} />
    </div>
  )

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        onPointerLeave={() => setActive(null)}
        className="relative flex w-full items-end gap-2 border-b-[1.5px] border-gray-200 pt-4 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-blue-500/40"
        style={{ height }}
      >
        {/* Bàn phím: thanh trượt ẩn chọn cột (mũi tên, Home, End), đọc nội dung cột qua aria-valuetext. */}
        <input
          type="range"
          className="sr-only"
          aria-label={label}
          aria-describedby={`${id}-table`}
          min={0}
          max={Math.max(0, bars.length - 1)}
          step={1}
          value={active ?? 0}
          aria-valuetext={bars.length > 0 ? barText(bars[active ?? 0]!, active ?? 0) : undefined}
          onChange={(e) => setActive(Number(e.target.value))}
          onFocus={() => setActive((a) => a ?? 0)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        />
        {bars.map((b, i) => (
          <div
            key={b.key}
            onPointerEnter={() => setActive(i)}
            className={cn('relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.75 rounded-md pt-1', i === active && 'bg-blue-50')}
          >
            {paired ? column(b.previous ?? 0, 'previous') : null}
            {column(b.value, 'current')}
            {i === active ? (
              <div role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-10 w-max max-w-64 -translate-x-1/2 rounded-lg bg-gray-900 px-3 py-2 text-caption font-bold text-white shadow-lg">
                {tooltip(b, i)}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex w-full gap-2 text-center text-label font-bold text-gray-500">
        {bars.map((b) => (
          <span key={b.key} className="min-w-0 flex-1">
            {b.label}
          </span>
        ))}
      </div>
      <table id={`${id}-table`} className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">{categoryLabel}</th>
            <th scope="col">{seriesLabel}</th>
            {paired && previousLabel ? <th scope="col">{previousLabel}</th> : null}
          </tr>
        </thead>
        <tbody>
          {bars.map((b) => (
            <tr key={b.key}>
              <th scope="row">{b.label}</th>
              <td>{formatValue(b.value)}</td>
              {paired && previousLabel ? <td>{formatValue(b.previous ?? 0)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
