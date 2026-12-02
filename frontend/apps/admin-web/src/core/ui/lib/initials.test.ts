import { describe, expect, it } from 'vitest'
import { avatarInitial } from './initials'

describe('avatarInitial', () => {
  it('lấy chữ đầu của từ cuối', () => {
    expect(avatarInitial('Trần Thu Hà')).toBe('H')
    expect(avatarInitial('  đỗ thanh tâm ')).toBe('T')
  })
  it('rỗng → ?', () => {
    expect(avatarInitial('')).toBe('?')
    expect(avatarInitial(null)).toBe('?')
  })
})
