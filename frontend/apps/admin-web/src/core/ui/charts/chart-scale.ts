/** Mức trần đẹp cho trục dọc (bội của 1, 2, 5 × 10^n) và các vạch lưới; giá trị âm coi như 0. */
export function niceMax(max: number): number {
  if (!(max > 0)) return 1
  const exp = 10 ** Math.floor(Math.log10(max))
  const f = max / exp
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10
  return nice * exp
}

/** Chọn chỉ số các nhãn trục ngang để không chồng nhau: luôn có đầu và cuối, cách đều, tối đa `max` nhãn. */
export function tickIndexes(count: number, max: number): number[] {
  if (count <= 0) return []
  if (count <= max) return Array.from({ length: count }, (_, i) => i)
  const step = (count - 1) / (max - 1)
  return [...new Set(Array.from({ length: max }, (_, i) => Math.round(i * step)))]
}

/** Chỉ số điểm gần nhất theo hoành độ con trỏ trong khung rộng `width`. */
export function nearestIndex(x: number, width: number, count: number): number {
  if (count <= 1 || width <= 0) return 0
  return Math.min(count - 1, Math.max(0, Math.round((x / width) * (count - 1))))
}
