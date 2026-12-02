import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { vi as t } from '@/test/viText'
import { Avatar } from './avatar'
import { FormField } from './form-field'
import { InlineAlert } from './inline-alert'
import { errorId } from './lib/ids'
import { Input } from './input'
import { PasswordInput } from './password-input'

describe('FormField + Input', () => {
  it('nhãn gắn với ô; có lỗi thì hiện dưới ô và ô aria-invalid', () => {
    render(
      <FormField label="Email" htmlFor="email" error="lỗi">
        <Input id="email" invalid aria-describedby={errorId('email')} />
      </FormField>,
    )
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('lỗi')
    expect(input.className).toContain('border-coral-500')
    // Giữ viền đỏ và vòng focus đỏ khi đang focus (không đổi sang xanh).
    expect(input.className).toContain('focus:border-coral-500')
    expect(input.className).toContain('focus:ring-coral-500/25')
  })
  it('không lỗi: không có dòng lỗi và không aria-invalid', () => {
    render(
      <FormField label="Email" htmlFor="email">
        <Input id="email" />
      </FormField>,
    )
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid')
    expect(document.getElementById(errorId('email'))).toBeNull()
  })
})

describe('PasswordInput', () => {
  it('mặc định ẩn; nút đổi nhãn và aria-pressed khi hiện', async () => {
    render(<PasswordInput aria-label="pw" />)
    const input = screen.getByLabelText('pw')
    expect(input).toHaveAttribute('type', 'password')
    const toggle = screen.getByRole('button', { name: t('ui.password.show') })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(toggle)
    expect(input).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: t('ui.password.hide') })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('InlineAlert', () => {
  it('có role alert và hiện nội dung', () => {
    render(<InlineAlert>x</InlineAlert>)
    expect(screen.getByRole('alert')).toHaveTextContent('x')
  })
})

describe('Avatar', () => {
  it('không có ảnh: chữ cái cuối của tên', () => {
    const { container } = render(<Avatar name="Trần Thu Hà" />)
    expect(container).toHaveTextContent('H')
  })
  it('có ảnh: hiện img', () => {
    const { container } = render(<Avatar name="A" src="https://x/y.png" />)
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://x/y.png')
  })
})
