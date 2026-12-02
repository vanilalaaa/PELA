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
  it('empty: tiêu đề, mô tả mặc định và không có nút', () => {
    render(<EmptyState />)
    expect(screen.getByRole('heading', { name: t('state.empty.title') })).toBeInTheDocument()
    expect(screen.getByText(t('state.empty.description'))).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
  it('empty: hành động tùy trang', () => {
    render(<EmptyState title="x" description="y" action={<button>go</button>} />)
    expect(screen.getByRole('button', { name: 'go' })).toBeInTheDocument()
  })
  it('noResults: chữ cố định, nút "Xóa bộ lọc" gọi onClearFilters, không có "Thử lại"', async () => {
    const onClear = vi.fn()
    render(<EmptyState variant="noResults" onClearFilters={onClear} />)
    expect(screen.getByRole('heading', { name: t('state.noResults.title') })).toBeInTheDocument()
    expect(screen.getByText(t('state.noResults.description'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t('common.retry') })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: t('state.noResults.clear') }))
    expect(onClear).toHaveBeenCalledOnce()
  })
  it('headingAs đổi cấp tiêu đề', () => {
    render(<EmptyState headingAs="h1" />)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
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
  it('đang xử lý: aria-disabled và aria-busy, giữ màu biến thể, không gọi onClick', async () => {
    const onClick = vi.fn()
    render(<LoadingButton loading variant="destructive" onClick={onClick}>save</LoadingButton>)
    const btn = screen.getByRole('button')
    expect(btn).toHaveAttribute('aria-disabled', 'true')
    expect(btn).toHaveAttribute('aria-busy', 'true')
    expect(btn).not.toBeDisabled()
    expect(btn.className).toContain('bg-coral-700')
    expect(btn.className).not.toMatch(/(^|\s)bg-gray-200/)
    expect(btn).toHaveTextContent(t('common.processing'))
    await userEvent.click(btn)
    expect(onClick).not.toHaveBeenCalled()
  })
  it('có loadingLabel thì thay nhãn khi đang xử lý', () => {
    render(<LoadingButton loading loadingLabel="busy">save</LoadingButton>)
    expect(screen.getByRole('button', { name: 'busy' })).toBeInTheDocument()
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
