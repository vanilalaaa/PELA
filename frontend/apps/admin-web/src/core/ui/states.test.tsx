import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { vi as t } from '@/test/viText'
import { EmptyState } from './empty-state'
import { ErrorState } from './error-state'
import { LoadingButton } from './loading-button'
import { OfflineBanner } from './offline-banner'
import { TableSkeleton } from './table-skeleton'

describe('EmptyState', () => {
  it('hiện tiêu đề, mô tả và hành động', () => {
    render(<EmptyState title={t('state.empty.title')} description={t('state.empty.description')} action={<button>go</button>} />)
    expect(screen.getByRole('heading', { name: t('state.empty.title') })).toBeInTheDocument()
    expect(screen.getByText(t('state.empty.description'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'go' })).toBeInTheDocument()
  })
})

describe('ErrorState', () => {
  it('là vùng alert, có "Thử lại" gọi onRetry', async () => {
    const onRetry = vi.fn()
    render(<ErrorState onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent(t('state.error.title'))
    await userEvent.click(screen.getByRole('button', { name: t('common.retry') }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
  it('đang thử lại thì khóa nút và báo trạng thái', () => {
    render(<ErrorState onRetry={() => undefined} retrying />)
    const btn = screen.getByRole('button', { name: t('state.error.retrying') })
    expect(btn).toBeDisabled()
    expect(btn).toHaveAttribute('aria-busy', 'true')
  })
  it('không có onRetry thì không có nút', () => {
    render(<ErrorState />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('LoadingButton', () => {
  it('đang xử lý: khóa, aria-busy, không gọi onClick', async () => {
    const onClick = vi.fn()
    render(<LoadingButton loading onClick={onClick}>save</LoadingButton>)
    const btn = screen.getByRole('button')
    expect(btn).toBeDisabled()
    expect(btn).toHaveAttribute('aria-busy', 'true')
    expect(btn).toHaveTextContent(t('common.processing'))
    await userEvent.click(btn)
    expect(onClick).not.toHaveBeenCalled()
  })
  it('bình thường: bấm được', async () => {
    const onClick = vi.fn()
    render(<LoadingButton onClick={onClick}>save</LoadingButton>)
    await userEvent.click(screen.getByRole('button', { name: 'save' }))
    expect(onClick).toHaveBeenCalledOnce()
  })
})

describe('TableSkeleton', () => {
  it('có vùng status báo đang tải và đúng số dòng', () => {
    const { container } = render(<TableSkeleton rows={3} columns={4} />)
    expect(screen.getByRole('status', { name: t('state.table.loading') })).toHaveAttribute('aria-busy', 'true')
    // 1 dòng tiêu đề + 3 dòng dữ liệu, mỗi dòng 4 ô
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(16)
  })
})

describe('OfflineBanner', () => {
  it('hiện khi mất mạng, ẩn khi có mạng lại', () => {
    render(<OfflineBanner />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByRole('status')).toHaveTextContent(t('state.offline.message'))
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
      window.dispatchEvent(new Event('online'))
    })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
  it('forceOffline luôn hiện (demo)', () => {
    render(<OfflineBanner forceOffline />)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})
