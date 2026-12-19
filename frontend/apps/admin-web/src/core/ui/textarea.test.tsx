import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Textarea } from './textarea'

describe('Textarea', () => {
  it('ô lỗi có aria-invalid và viền coral', () => {
    render(<Textarea aria-label="ghi chu" invalid />)
    const box = screen.getByLabelText('ghi chu')
    expect(box).toHaveAttribute('aria-invalid', 'true')
    expect(box.className).toContain('border-coral-500')
  })

  it('mặc định 3 dòng, không báo lỗi', () => {
    render(<Textarea aria-label="ghi chu" />)
    const box = screen.getByLabelText('ghi chu')
    expect(box).toHaveAttribute('rows', '3')
    expect(box).not.toHaveAttribute('aria-invalid')
  })
})
