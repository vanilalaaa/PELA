import { describe, expect, it } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('bỏ giá trị falsy và ghép class', () => {
    const hidden = false as boolean
    expect(cn('a', hidden && 'b', undefined, 'c')).toBe('a c')
  })
  it('class sau thắng class trước khi xung đột', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4')
  })
})
