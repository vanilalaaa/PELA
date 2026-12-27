import { CaretDown, X } from '@phosphor-icons/react'
import { useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/core/ui/lib/cn'
import { filterAdminOptions } from '../application/adminOptions'
import type { AdminOption } from '../application/types'

/**
 * Ô lọc Admin dạng combobox (Figma Admin/Combobox, ADMIN-FLOW-23): gõ để tìm không phân biệt dấu, chọn từ danh sách;
 * không có kết quả thì hiện "Không có kết quả phù hợp". Bàn phím: mũi tên, Enter, Esc.
 */
export function AdminCombobox({
  options,
  value,
  onChange,
  loading = false,
  error = false,
  onRetry,
}: {
  options: readonly AdminOption[]
  value: string | null
  onChange: (adminId: string | null) => void
  loading?: boolean
  /** Tải danh sách Admin lỗi: báo không tải được kèm Thử lại (không báo "không có kết quả"). */
  error?: boolean
  onRetry?: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const listId = `${id}-list`
  const inputRef = useRef<HTMLInputElement>(null)
  const selected = options.find((o) => o.adminId === value) ?? null
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  // Khi đóng, ô hiện tên Admin đang chọn; khi đang gõ hiện chữ gõ.
  const shown = open ? text : (selected?.fullName ?? '')
  const matches = useMemo(() => filterAdminOptions(options, open ? text : ''), [options, open, text])

  const choose = (adminId: string | null) => {
    onChange(adminId)
    setOpen(false)
    setText('')
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault()
      choose(matches[active]!.adminId)
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      setText('')
    }
  }

  return (
    <div
      className="relative"
      // Chỉ đóng khi focus rời cả cụm (ô nhập, nút xóa, nút Thử lại): Tab từ ô nhập tới được nút Thử lại.
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setOpen(false)
        setText('')
      }}
    >
      <div
        className={cn(
          'flex h-11 w-60 items-center gap-2 rounded-input border-[1.5px] bg-white px-3.5 focus-within:border-blue-500',
          value ? 'border-blue-300 bg-blue-50' : 'border-gray-200',
        )}
      >
        <label htmlFor={`${id}-input`} className="shrink-0 font-semibold text-gray-500">
          {t('activity.filters.admin')}
        </label>
        <input
          ref={inputRef}
          id={`${id}-input`}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? `${id}-opt-${matches[active]!.adminId}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={t('activity.filters.adminPlaceholder')}
          value={shown}
          onFocus={() => {
            setOpen(true)
            setText('')
            setActive(0)
          }}
          onChange={(e) => {
            setOpen(true)
            setText(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 bg-transparent font-semibold text-gray-700 outline-none placeholder:text-gray-400"
        />
        {value ? (
          <button
            type="button"
            aria-label={t('activity.filters.adminClear')}
            // onMouseDown: xóa trước khi ô mất focus.
            onMouseDown={(e) => {
              e.preventDefault()
              choose(null)
            }}
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
          >
            <X aria-hidden="true" size={14} weight="bold" />
          </button>
        ) : null}
        <CaretDown aria-hidden="true" size={16} weight="bold" className="shrink-0 text-blue-500" />
      </div>
      {open ? (
        error ? (
          <div className="absolute top-12 left-0 z-40 flex w-72 items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 shadow-md">
            <output className="text-coral-700">{t('activity.filters.adminLoadFailed')}</output>
            {onRetry ? (
              <button
                type="button"
                // onMouseDown: giữ focus ở ô nhập khi bấm chuột; người dùng bàn phím tới nút bằng Tab.
                onMouseDown={(e) => e.preventDefault()}
                // Nút này biến mất khi tải lại xong: đưa focus về ô nhập để không rơi focus và vẫn dùng được bàn phím.
                onClick={() => {
                  inputRef.current?.focus()
                  onRetry()
                }}
                className="shrink-0 cursor-pointer rounded-md px-2 py-1 font-extrabold text-blue-700 hover:bg-blue-50"
              >
                {t('common.retry')}
              </button>
            ) : null}
          </div>
        ) : loading || matches.length === 0 ? (
          <output className="absolute top-12 left-0 z-40 block w-72 rounded-xl border border-gray-200 bg-white px-3 py-2 text-gray-500 shadow-md">
            {loading ? t('common.loading') : t('activity.filters.adminNone')}
          </output>
        ) : (
          // Danh sách gợi ý là <select size> (vai trò listbox và option có sẵn); ô nhập giữ focus và trỏ tới mục đang chọn bằng aria-activedescendant.
          // size ≥ 2: size 1 làm trình duyệt vẽ dropdown đóng và bấm chuột không chọn được khi chỉ còn một kết quả.
          <select
            id={listId}
            size={Math.max(2, Math.min(matches.length, 8))}
            tabIndex={-1}
            aria-label={t('activity.filters.adminList')}
            value={matches[active]?.adminId ?? ''}
            onChange={(e) => choose(e.target.value || null)}
            // Giữ focus ở ô nhập (focus rời cụm thì danh sách đóng) và chọn ngay khi nhấn chuột lên một mục.
            onMouseDown={(e) => {
              e.preventDefault()
              if (e.target instanceof HTMLOptionElement && e.target.value) choose(e.target.value)
            }}
            className="absolute top-12 left-0 z-40 w-72 overflow-auto rounded-xl border border-gray-200 bg-white p-1.5 font-semibold text-gray-700 shadow-md outline-none"
          >
            {matches.map((o) => (
              <option key={o.adminId} id={`${id}-opt-${o.adminId}`} value={o.adminId} className="rounded-lg px-3 py-2">
                {o.email ? `${o.fullName} · ${o.email}` : o.fullName}
              </option>
            ))}
          </select>
        )
      ) : null}
    </div>
  )
}
