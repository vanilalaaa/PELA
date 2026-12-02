import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '@/app/session/sessionStore'
import { TestProviders } from '@/test/TestProviders'
import { useLogout } from './useLogout'

function Button() {
  const logout = useLogout()
  return <button onClick={() => void logout()}>out</button>
}

describe('useLogout', () => {
  beforeEach(() => useSession.setState({ status: 'signedIn', me: { adminId: '1', fullName: 'A', email: 'a@b.c', avatarUrl: null }, notice: null }))

  it.each([['thành công', () => Promise.resolve()], ['API lỗi', () => Promise.reject(new Error('boom'))]])('%s: vẫn xóa phiên, cache và về /login', async (_name, logoutImpl) => {
    const qc = new QueryClient()
    qc.setQueryData(['x'], 1)
    const logout = vi.fn(logoutImpl)
    const router = createMemoryRouter([{ path: '/', element: <Button /> }, { path: '/login', element: <p>login</p> }])
    render(
      <TestProviders auth={{ logout }} queryClient={qc}>
        <RouterProvider router={router} />
      </TestProviders>,
    )
    await userEvent.click(screen.getByText('out'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(logout).toHaveBeenCalled()
    expect(useSession.getState().status).toBe('signedOut')
    expect(qc.getQueryData(['x'])).toBeUndefined()
  })
})
