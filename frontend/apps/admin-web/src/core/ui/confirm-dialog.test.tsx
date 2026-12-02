import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { vi as t } from '@/test/viText'
import { ConfirmDialog } from './confirm-dialog'

const base = { open: true, title: 'tiêu đề', description: 'mô tả', confirmLabel: 'ok' }

describe('ConfirmDialog', () => {
  it('xác nhận gọi onConfirm; Hủy và Esc gọi onOpenChange(false)', async () => {
    const onConfirm = vi.fn()
    const onOpenChange = vi.fn()
    render(<ConfirmDialog {...base} onConfirm={onConfirm} onOpenChange={onOpenChange} />)
    expect(screen.getByRole('dialog', { name: 'tiêu đề' })).toHaveAccessibleDescription('mô tả')
    await userEvent.click(screen.getByRole('button', { name: 'ok' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: t('common.cancel') }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    onOpenChange.mockClear()
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('phá hủy: nút xác nhận dùng màu coral', () => {
    render(<ConfirmDialog {...base} destructive onConfirm={() => undefined} onOpenChange={() => undefined} />)
    expect(screen.getByRole('button', { name: 'ok' }).className).toContain('bg-coral-100')
  })

  it('đang xử lý: khóa cả hai nút, chặn Esc và bấm ra ngoài', async () => {
    const onOpenChange = vi.fn()
    const onConfirm = vi.fn()
    render(<ConfirmDialog {...base} pending onConfirm={onConfirm} onOpenChange={onOpenChange} />)
    const confirm = screen.getByRole('button', { name: new RegExp(t('common.processing')) })
    expect(confirm).toBeDisabled()
    expect(confirm).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: t('common.cancel') })).toBeDisabled()
    await userEvent.keyboard('{Escape}')
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const overlay = document.querySelector<HTMLElement>('.bg-scrim')
    expect(overlay).not.toBeNull()
    await user.click(overlay!)
    await user.click(confirm)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
