import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { vi as t } from '@/test/viText'
import { SuspendDialog, type SuspendDialogProps } from './suspend-dialog'

function setup(props: Partial<SuspendDialogProps> = {}) {
  const onSubmit = vi.fn()
  const onOpenChange = vi.fn()
  render(<SuspendDialog open count={1} onOpenChange={onOpenChange} onSubmit={onSubmit} {...props} />)
  return { onSubmit, onOpenChange }
}
const submitButton = () => screen.getByRole('button', { name: t('suspend.confirm') })

describe('SuspendDialog', () => {
  it('ghi đủ hệ quả UC-16 bước 3 và nhắc người học thấy lý do', () => {
    setup()
    expect(screen.getByRole('dialog', { name: t('suspend.title') })).toHaveAccessibleDescription('Người học bị đăng xuất khỏi mọi thiết bị, bị ẩn khỏi người học khác và nhận email thông báo.')
    expect(screen.getByText('Người học sẽ thấy lý do này khi đăng nhập.')).toBeInTheDocument()
    expect(screen.getByText('0/255')).toBeInTheDocument()
  })

  it('đình chỉ hàng loạt: tiêu đề nêu số tài khoản', () => {
    setup({ count: 3 })
    expect(screen.getByRole('dialog', { name: 'Đình chỉ 3 tài khoản?' })).toBeInTheDocument()
  })

  it('gửi 7 ngày mặc định với lý do đã trim', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText(t('suspend.reason')), '  Spam  ')
    await userEvent.click(submitButton())
    expect(onSubmit).toHaveBeenCalledWith({ days: 7, reason: 'Spam' })
  })

  it('30 ngày, số ngày khác và vĩnh viễn', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText(t('suspend.reason')), 'x')
    await userEvent.click(screen.getByRole('radio', { name: '30 ngày' }))
    await userEvent.click(submitButton())
    expect(onSubmit).toHaveBeenLastCalledWith({ days: 30, reason: 'x' })

    await userEvent.click(screen.getByRole('radio', { name: 'Số ngày khác' }))
    await userEvent.type(screen.getByLabelText(t('suspend.daysLabel')), '12')
    await userEvent.click(submitButton())
    expect(onSubmit).toHaveBeenLastCalledWith({ days: 12, reason: 'x' })

    await userEvent.click(screen.getByRole('radio', { name: 'Vĩnh viễn' }))
    expect(screen.queryByLabelText(t('suspend.daysLabel'))).not.toBeInTheDocument()
    await userEvent.click(submitButton())
    expect(onSubmit).toHaveBeenLastCalledWith({ days: null, reason: 'x' })
  })

  it('thiếu lý do hoặc số ngày sai thì báo lỗi dưới ô và không gửi', async () => {
    const { onSubmit } = setup()
    await userEvent.click(submitButton())
    expect(screen.getByText(t('suspend.errors.reason.required'))).toBeInTheDocument()
    expect(screen.getByLabelText(t('suspend.reason'))).toHaveAttribute('aria-invalid', 'true')

    await userEvent.click(screen.getByRole('radio', { name: 'Số ngày khác' }))
    await userEvent.type(screen.getByLabelText(t('suspend.daysLabel')), '0')
    await userEvent.click(submitButton())
    expect(screen.getByText(t('suspend.errors.days'))).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText(t('suspend.reason')), 'ok')
    expect(screen.queryByText(t('suspend.errors.reason.required'))).not.toBeInTheDocument()
  })

  it('lý do quá 255 ký tự bị chặn, bộ đếm đổi màu', async () => {
    const { onSubmit } = setup()
    await userEvent.click(screen.getByLabelText(t('suspend.reason')))
    await userEvent.paste('a'.repeat(256))
    expect(screen.getByText('256/255').className).toContain('text-coral-700')
    await userEvent.click(submitButton())
    expect(screen.getByText('Lý do tối đa 255 ký tự.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('điền sẵn lý do (sửa được), hiện dòng phụ và lỗi từ server', async () => {
    const { onSubmit } = setup({ defaultReason: 'tu report', note: <p>dong phu</p>, error: 'loi may chu' })
    expect(screen.getByLabelText(t('suspend.reason'))).toHaveValue('tu report')
    expect(screen.getByText('dong phu')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('loi may chu')
    await userEvent.click(submitButton())
    expect(onSubmit).toHaveBeenCalledWith({ days: 7, reason: 'tu report' })
  })

  it('đang xử lý: khóa ô nhập, chặn gửi lại, Hủy và Esc', async () => {
    const { onSubmit, onOpenChange } = setup({ defaultReason: 'x', pending: true })
    expect(screen.getByLabelText(t('suspend.reason'))).toBeDisabled()
    expect(screen.getByRole('button', { name: t('suspend.pending') })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: t('common.cancel') })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: t('suspend.pending') }))
    await userEvent.keyboard('{Escape}')
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('Hủy đóng hộp', async () => {
    const { onOpenChange } = setup()
    await userEvent.click(screen.getByRole('button', { name: t('common.cancel') }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
