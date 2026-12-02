import type { ReactNode } from 'react'
import { WarningCircle } from '@phosphor-icons/react'
import { errorId } from './lib/ids'

/**
 * Nhãn + ô nhập + dòng lỗi dưới ô (UI-2). `htmlFor` là id của ô; dòng lỗi có id `${htmlFor}-error`
 * để ô gắn `aria-describedby` (xem `errorId`).
 */
export function FormField({ label, htmlFor, error, children }: { label: string; htmlFor: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="font-extrabold text-gray-900">
        {label}
      </label>
      {children}
      {error ? (
        <p id={errorId(htmlFor)} className="flex items-center gap-1.5 text-caption font-bold text-coral-700">
          <WarningCircle aria-hidden="true" size={14} weight="bold" />
          {error}
        </p>
      ) : null}
    </div>
  )
}
