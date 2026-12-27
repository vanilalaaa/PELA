import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/** Cỡ chữ tự đặt trong theme (`--text-*`): khai báo để class sau thắng class trước cùng nhóm cỡ chữ và không đè màu chữ. */
const twMerge = extendTailwindMerge({ extend: { classGroups: { 'font-size': [{ text: ['title', 'heading', 'body', 'caption', 'label', 'avatar-lg'] }] } } })

/** Ghép class Tailwind; class sau thắng class trước khi xung đột (hàm chuẩn của shadcn/ui). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
