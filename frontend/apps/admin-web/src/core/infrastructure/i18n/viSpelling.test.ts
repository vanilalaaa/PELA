import { describe, expect, it } from 'vitest'
import dev from './locales/dev.vi.json'
import viMain from './locales/vi.json'

const vi = { ...viMain, ...dev }

/**
 * Chính tả dấu thanh kiểu cũ (AGENTS.md, mục giọng văn): vần mở oa, oe, uy đặt dấu trên nguyên âm đầu.
 * Chặn các dạng kiểu mới như xoá, khoá, hoà, toạ, khoẻ, huỷ, thuỷ. Vần có âm cuối (hoàn, khoản) và "qu" không tính.
 */
const NEW_STYLE_OPEN = /(?<![qQ])(o[áàảãạéèẻẽẹ]|u[ýỳỷỹỵ])(?![\p{L}])/iu

function collect(node: unknown, path: string, out: { path: string; text: string }[]) {
  if (typeof node === 'string') out.push({ path, text: node })
  else if (Array.isArray(node)) node.forEach((v, i) => collect(v, `${path}[${i}]`, out))
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) collect(v, path ? `${path}.${k}` : k, out)
  }
}

describe('vi.json: dấu thanh kiểu cũ', () => {
  it('không còn xoá, khoá, hoà, huỷ… (dùng xóa, khóa, hòa, hủy…)', () => {
    const all: { path: string; text: string }[] = []
    collect(vi, '', all)
    const bad = all
      .filter((s) => s.text.split(/[^\p{L}]+/u).some((w) => NEW_STYLE_OPEN.test(w)))
      .map((s) => `${s.path}: ${s.text}`)
    expect(bad).toEqual([])
  })

  it('bắt được dạng kiểu mới và bỏ qua dạng đúng (kiểm chứng biểu thức)', () => {
    for (const w of ['xoá', 'khoá', 'hoà', 'toạ', 'khoẻ', 'loè', 'huỷ', 'thuỷ', 'luỹ']) expect(NEW_STYLE_OPEN.test(w)).toBe(true)
    for (const w of ['xóa', 'khóa', 'hòa', 'tọa', 'khỏe', 'hủy', 'hoàn', 'khoản', 'thoát', 'quý', 'quà', 'toán', 'thuyết', 'quyển']) {
      expect(NEW_STYLE_OPEN.test(w)).toBe(false)
    }
  })

  it('giọng văn: không "mình", "nha", "nhé", dấu "!" hay emoji', () => {
    const all: { path: string; text: string }[] = []
    collect(vi, '', all)
    const bad = all
      .filter((s) => /(^|\s)(mình|nha|nhé)(\s|[.,]|$)|!|\p{Extended_Pictographic}/iu.test(s.text))
      .map((s) => `${s.path}: ${s.text}`)
    expect(bad).toEqual([])
  })
})
