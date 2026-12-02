import { describe, expect, it } from 'vitest'

const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i

/** Mã nguồn (trừ test) đọc dạng chuỗi thô. */
const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Bỏ chú thích để chữ trong comment tiếng Việt không bị tính là chuỗi hiển thị. */
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

describe('chữ giao diện nằm trong vi.json', () => {
  it('quét được mã nguồn', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(5)
  })

  it('không có chữ tiếng Việt trong mã nguồn (ngoài chú thích và test)', () => {
    const bad = Object.entries(sources).flatMap(([file, code]) =>
      stripComments(code)
        .split('\n')
        .filter((line) => VIETNAMESE.test(line))
        .map((line) => `${file}: ${line.trim()}`),
    )
    expect(bad).toEqual([])
  })
})
