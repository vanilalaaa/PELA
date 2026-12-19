/**
 * Định dạng hiển thị dùng chung cho admin-web (R1.0, tiếng Việt):
 * ngày dd/mm/yyyy, giờ HH:mm, múi giờ Asia/Ho_Chi_Minh; số kiểu vi-VN (1.250; thập phân dùng dấu phẩy: 4,2).
 * Tự ghép từ các phần của Intl.DateTimeFormat để kết quả giống nhau ở mọi trình duyệt và Node.
 */
import { TIME_ZONE } from './timeZone'

export { TIME_ZONE }

const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

type Input = Date | string | number | null | undefined

function toParts(value: Input): Record<string, string> | null {
  if (value === null || value === undefined || value === '') return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const out: Record<string, string> = {}
  for (const p of parts.formatToParts(date)) out[p.type] = p.value
  return out
}

/** dd/mm/yyyy theo giờ Việt Nam; giá trị rỗng hoặc sai → "". */
export function formatDate(value: Input): string {
  const p = toParts(value)
  return p ? `${p.day}/${p.month}/${p.year}` : ''
}

/** HH:mm theo giờ Việt Nam (24 giờ). */
export function formatTime(value: Input): string {
  const p = toParts(value)
  return p ? `${p.hour}:${p.minute}` : ''
}

/** "HH:mm dd/mm/yyyy". */
export function formatDateTime(value: Input): string {
  const p = toParts(value)
  return p ? `${p.hour}:${p.minute} ${p.day}/${p.month}/${p.year}` : ''
}

/** Số có dấu chấm ngăn nghìn, dấu phẩy thập phân. Giá trị không hữu hạn → "". */
export function formatNumber(value: number | null | undefined, fractionDigits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return ''
  const fixed = Math.abs(value).toFixed(fractionDigits)
  const [int = '0', frac] = fixed.split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const sign = value < 0 && Number(fixed) !== 0 ? '-' : ''
  return frac ? `${sign}${grouped},${frac}` : `${sign}${grouped}`
}

export * from './dateRange'
export * from './normalizeVi'
export * from './duration'
