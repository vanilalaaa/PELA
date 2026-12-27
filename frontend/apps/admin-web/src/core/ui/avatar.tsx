import { useState } from 'react'
import { avatarInitial } from './lib/initials'
import { cn } from './lib/cn'

/**
 * Avatar tròn: ảnh nếu có, không thì chữ cái cuối của tên (Baloo ExtraBold 14, nền blue-100).
 * Ảnh tải lỗi (URL ký tạm đã hết hạn, đường dẫn sai) thì hiện chữ cái thay cho ảnh vỡ.
 */
export function Avatar({ name, src, className }: { name: string | null | undefined; src?: string | null; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  return src && src !== failedSrc ? (
    <img src={src} alt="" aria-hidden="true" className={cn('size-9 rounded-full object-cover', className)} onError={() => setFailedSrc(src)} />
  ) : (
    <span
      aria-hidden="true"
      className={cn('flex size-9 items-center justify-center rounded-full bg-blue-100 font-display text-body font-extrabold text-blue-700', className)}
    >
      {avatarInitial(name)}
    </span>
  )
}
