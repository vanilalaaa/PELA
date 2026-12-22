import { CircleNotch } from '@phosphor-icons/react'
import { cn } from './lib/cn'

/**
 * Bộ chọn kỳ dạng tab phân đoạn (Figma Admin/PeriodSelector, Tabs): nền gray-100, tab đang chọn nền trắng chữ blue-700.
 * Dùng `aria-pressed` như nút kỳ ở thanh lọc bảng; nhãn do trang truyền (vi.json).
 * `pendingValue`: kỳ vừa chọn đang tải (trang vẫn hiện số liệu kỳ cũ): nút đó có vòng quay và `aria-busy`.
 */
export function PeriodTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  pendingValue = null,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  pendingValue?: T | null
}) {
  return (
    <fieldset className="m-0 flex h-12 min-w-0 shrink-0 items-center gap-1 rounded-full border-0 bg-gray-100 p-1">
      <legend className="sr-only">{label}</legend>
      {options.map((o) => {
        const pending = o.value === pendingValue
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            aria-busy={pending || undefined}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex h-full min-w-18 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 font-display font-bold transition-colors',
              o.value === value ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-900',
            )}
          >
            {pending ? <CircleNotch aria-hidden="true" size={14} weight="bold" className="animate-spin" /> : null}
            {o.label}
          </button>
        )
      })}
    </fieldset>
  )
}
