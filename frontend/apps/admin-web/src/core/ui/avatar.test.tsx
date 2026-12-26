import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar } from './avatar'

describe('Avatar', () => {
  it('có ảnh thì hiện ảnh; ảnh tải lỗi (URL hết hạn, đường dẫn sai) thì hiện chữ cái thay cho ảnh vỡ', () => {
    const { container, rerender } = render(<Avatar name="Hoàng Thị Thảo Uyên" src="https://x.test/a.jpg" />)
    const img = container.querySelector('img')!
    expect(img).toHaveAttribute('src', 'https://x.test/a.jpg')
    fireEvent.error(img)
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('U')
    // URL mới (ví dụ vừa đổi ảnh) thì thử hiện lại ảnh
    rerender(<Avatar name="Hoàng Thị Thảo Uyên" src="https://x.test/b.jpg" />)
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://x.test/b.jpg')
  })
})
