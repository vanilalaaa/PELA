import { Toaster as Sonner, type ToasterProps } from 'sonner'

/** Vùng hiện Toast (Figma Toast: nền mint cho thành công, coral cho lỗi). Đặt một lần ở Providers. */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-center"
      toastOptions={{
        classNames: {
          toast: 'rounded-lg border border-gray-200 bg-white font-bold text-gray-900 shadow-lg',
          success: 'border-success-fg bg-success-bg text-success-fg',
          error: 'border-coral-500 bg-coral-100 text-coral-700',
        },
      }}
      {...props}
    />
  )
}
