/** Các phần của một mốc kỳ yyyy-mm-dd (ngày trong tuần 0 = Chủ nhật), để giao diện ghép nhãn trục và tooltip qua i18n. */
export function periodParts(period: string): { year: number; month: number; day: number; weekday: number } {
  const [year = 0, month = 1, day = 1] = period.split('-').map(Number)
  return { year, month, day, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() }
}

const two = (n: number) => String(n).padStart(2, '0')

/** "16/12" của một ngày yyyy-mm-dd. */
export const dayMonth = (period: string): string => {
  const p = periodParts(period)
  return `${two(p.day)}/${two(p.month)}`
}

/** "16/12/2026" của một ngày yyyy-mm-dd (không đổi múi giờ: đây đã là ngày theo giờ Việt Nam của server). */
export const fullDate = (period: string): string => {
  const p = periodParts(period)
  return `${two(p.day)}/${two(p.month)}/${p.year}`
}
