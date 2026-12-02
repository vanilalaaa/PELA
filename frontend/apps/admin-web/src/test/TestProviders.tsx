import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { AuthUseCases } from '@/features/auth/application/authUseCases'
import { UseCasesContext, type UseCases } from '@/app/useCases'

/** Bọc test của trang cần use case và QueryClient; `auth` ghi đè từng hàm khi cần. */
export function TestProviders({ children, auth, queryClient }: { children: ReactNode; auth?: Partial<AuthUseCases>; queryClient?: QueryClient }) {
  const value: UseCases = {
    auth: {
      login: () => Promise.reject(new Error('login not stubbed')),
      loadSession: () => Promise.resolve(null),
      logout: () => Promise.resolve(),
      ...auth,
    },
    serverClock: { offsetMs: () => 0 },
  }
  return (
    <UseCasesContext.Provider value={value}>
      <QueryClientProvider client={queryClient ?? new QueryClient()}>{children}</QueryClientProvider>
    </UseCasesContext.Provider>
  )
}
