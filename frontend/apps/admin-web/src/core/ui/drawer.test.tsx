import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { vi as t } from '@/test/viText'
import { Drawer } from './drawer'

const base = { open: true, title: 'Chi tiết', description: 'mô tả drawer' }

describe('Drawer', () => {
  it('là hộp thoại có tên và mô tả; thân và chân hiện đủ', () => {
    render(
      <Drawer {...base} badge={<span>chip</span>} footer={<button type="button">hành động</button>} onOpenChange={() => undefined}>
        <p>nội dung</p>
      </Drawer>,
    )
    expect(screen.getByRole('dialog', { name: 'Chi tiết' })).toHaveAccessibleDescription('mô tả drawer')
    expect(screen.getByText('chip')).toBeInTheDocument()
    expect(screen.getByText('nội dung')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'hành động' })).toBeInTheDocument()
  })

  it('nút Đóng và Esc gọi onOpenChange(false)', async () => {
    const onOpenChange = vi.fn()
    render(
      <Drawer {...base} onOpenChange={onOpenChange}>
        <p>x</p>
      </Drawer>,
    )
    await userEvent.click(screen.getByRole('button', { name: t('common.close') }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    onOpenChange.mockClear()
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('đang xử lý: Esc không đóng, nút Đóng vô hiệu', async () => {
    const onOpenChange = vi.fn()
    render(
      <Drawer {...base} pending onOpenChange={onOpenChange}>
        <p>x</p>
      </Drawer>,
    )
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: t('common.close') })).toBeDisabled()
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-busy', 'true')
  })

  it('đóng thì không còn trong DOM', () => {
    render(
      <Drawer {...base} open={false} onOpenChange={() => undefined}>
        <p>x</p>
      </Drawer>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
