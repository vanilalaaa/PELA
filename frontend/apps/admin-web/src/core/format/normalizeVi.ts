/** Chuẩn hóa chữ để so khớp không phân biệt dấu: bỏ dấu tiếng Việt, đ/Đ → d, chữ thường, bỏ khoảng trắng hai đầu. */
export function normalizeVi(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[\u0111\u0110]/g, 'd') // đ, Đ
    .trim()
    .toLowerCase()
}
