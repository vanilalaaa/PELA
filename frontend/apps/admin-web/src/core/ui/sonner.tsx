import type { CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

/** Biến màu của sonner trỏ vào token (Figma Toast: nền mint cho thành công, coral cho lỗi). */
const tokens = {
  '--normal-bg': 'var(--color-white)',
  '--normal-text': 'var(--color-gray-900)',
  '--normal-border': 'var(--color-gray-200)',
  '--success-bg': 'var(--color-success-bg)',
  '--success-text': 'var(--color-success-fg)',
  '--success-border': 'var(--color-success-fg)',
  '--error-bg': 'var(--color-coral-100)',
  '--error-text': 'var(--color-coral-700)',
  '--error-border': 'var(--color-coral-500)',
  '--border-radius': 'var(--radius-lg)',
} as CSSProperties

/** Vùng hiện Toast. Đặt một lần ở Providers. */
export function Toaster(props: ToasterProps) {
  return <Sonner position="bottom-right" offset={24} expand visibleToasts={6} richColors style={tokens} toastOptions={{ classNames: { toast: 'font-bold shadow-lg' } }} {...props} />
}
