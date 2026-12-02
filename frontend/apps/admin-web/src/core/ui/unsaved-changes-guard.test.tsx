import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { vi as t } from '@/test/viText'
import { UnsavedChangesGuard } from './unsaved-changes-guard'

function setup(dirty: boolean) {
  const router = createMemoryRouter(
    [
      {
        path: '/edit',
        element: (
          <>
            <UnsavedChangesGuard dirty={dirty} />
            <Link to="/other">đi nơi khác</Link>
            <Link to="/edit?job=1">cùng trang</Link>
          </>
        ),
      },
      { path: '/other', element: <p>trang khác</p> },
    ],
    { initialEntries: ['/edit'] },
  )
  render(<RouterProvider router={router} />)
  return { router, user: userEvent.setup() }
}

describe('UnsavedChangesGuard', () => {
  it('không có thay đổi: đi trang khác bình thường', async () => {
    const { router, user } = setup(false)
    await user.click(screen.getByText('đi nơi khác'))
    expect(router.state.location.pathname).toBe('/other')
  })

  it('có thay đổi: hỏi "Thay đổi chưa lưu sẽ mất."; Ở lại giữ nguyên trang; Rời trang thì đi', async () => {
    const { router, user } = setup(true)
    await user.click(screen.getByText('đi nơi khác'))
    expect(await screen.findByText(t('common.unsaved.description'))).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/edit')
    await user.click(screen.getByRole('button', { name: t('common.unsaved.stay') }))
    expect(router.state.location.pathname).toBe('/edit')
    expect(screen.queryByText(t('common.unsaved.description'))).not.toBeInTheDocument()
    await user.click(screen.getByText('đi nơi khác'))
    await user.click(await screen.findByRole('button', { name: t('common.unsaved.leave') }))
    expect(router.state.location.pathname).toBe('/other')
  })

  it('đổi query trong cùng trang không bị chặn', async () => {
    const { router, user } = setup(true)
    await user.click(screen.getByText('cùng trang'))
    expect(router.state.location.search).toBe('?job=1')
    expect(screen.queryByText(t('common.unsaved.description'))).not.toBeInTheDocument()
  })

  it('beforeunload bị chặn khi có thay đổi, không chặn khi không có', () => {
    const { unmount } = render(<></>)
    unmount()
    setup(true)
    const dirtyEvent = new Event('beforeunload', { cancelable: true })
    act(() => void window.dispatchEvent(dirtyEvent))
    expect(dirtyEvent.defaultPrevented).toBe(true)
  })

  it('không có thay đổi thì không đăng ký beforeunload', () => {
    setup(false)
    const e = new Event('beforeunload', { cancelable: true })
    act(() => void window.dispatchEvent(e))
    expect(e.defaultPrevented).toBe(false)
  })
})
