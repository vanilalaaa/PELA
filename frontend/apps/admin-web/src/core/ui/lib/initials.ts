/** Chữ cái đầu cho avatar: lấy chữ đầu của từ cuối (tên riêng tiếng Việt đứng cuối), viết hoa. Rỗng → "?". */
export function avatarInitial(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  const last = words[words.length - 1]
  if (!last) return '?'
  return (Array.from(last)[0] ?? '?').toLocaleUpperCase('vi')
}
