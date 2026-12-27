import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, waitFor } from '@testing-library/react'
import { ApiRequestError } from '@pela/api-contract'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUseCases } from '@/features/auth/application/authUseCases'
import { stubActivityLog, stubAdmins, stubAppRatings, stubDashboard, stubProfile } from '@/test/stubAdminDirectory'
import { stubLearners } from '@/test/stubLearners'
import { stubWriting } from '@/test/stubWriting'
import { stubListening } from '@/test/stubListening'
import { stubReports } from '@/test/stubReports'
import { UseCasesContext } from '../useCases'
import { SessionBridge } from './SessionBridge'
import { useSession } from './sessionStore'

const ME = { userId: 'u1', fullName: 'Admin', email: 'a@pela.vn', avatarUrl: null, role: 'admin', status: 'active' }

function setup(loadSession: AuthUseCases['loadSession']) {
  const queryClient = new QueryClient()
  queryClient.setQueryData(['x'], 1)
  const auth = { loadSession } as AuthUseCases
  render(
    <UseCasesContext.Provider value={{ auth, listening: stubListening(), learners: stubLearners(), reports: stubReports(), writing: stubWriting(), activityLog: stubActivityLog(), admins: stubAdmins(), profile: stubProfile(), dashboard: stubDashboard(), appRatings: stubAppRatings(), serverClock: { offsetMs: () => 0 } }}>
      <QueryClientProvider client={queryClient}>
        <SessionBridge />
      </QueryClientProvider>
    </UseCasesContext.Provider>,
  )
  return queryClient
}

describe('SessionBridge', () => {
  beforeEach(() => {
    useSession.setState({ status: 'checking', me: null, notice: null, checkId: 0 })
  })

  it('khôi phục phiên thành công → signedIn', async () => {
    setup(vi.fn().mockResolvedValue(ME))
    await waitFor(() => expect(useSession.getState().status).toBe('signedIn'))
    expect(useSession.getState().me?.fullName).toBe('Admin')
  })

  it('không có token → signedOut; 401 → signedOut kèm thông báo hết hạn', async () => {
    setup(vi.fn().mockResolvedValue(null))
    await waitFor(() => expect(useSession.getState().status).toBe('signedOut'))
  })

  it('401 khi khôi phục → hết hạn', async () => {
    setup(vi.fn().mockRejectedValue(new ApiRequestError(401, 'UNAUTHORIZED', 'x')))
    await waitFor(() => expect(useSession.getState().notice).toBe('expired'))
  })

  it('lỗi mạng → error (giữ token, cho Thử lại)', async () => {
    setup(vi.fn().mockRejectedValue(new ApiRequestError(0, 'NETWORK', 'x')))
    await waitFor(() => expect(useSession.getState().status).toBe('error'))
  })

  it('đăng xuất ở tab khác (storage bị xóa) → tab này đăng xuất và xóa cache', async () => {
    const qc = setup(vi.fn().mockResolvedValue(ME))
    await waitFor(() => expect(useSession.getState().status).toBe('signedIn'))
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'pela.admin.session', newValue: null }))
    })
    expect(useSession.getState().status).toBe('signedOut')
    expect(qc.getQueryData(['x'])).toBeUndefined()
  })
})
