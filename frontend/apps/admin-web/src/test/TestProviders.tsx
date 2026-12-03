import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { AuthUseCases } from '@/features/auth/application/authUseCases'
import { UseCasesContext, type ListeningUseCases, type UseCases, type WritingUseCases } from '@/app/useCases'
import type { LearnersUseCases } from '@/features/learners/application/learnersUseCases'
import type { ReportsUseCases } from '@/features/reports/application/reportsUseCases'
import { stubLearners } from './stubLearners'
import { stubListening } from './stubListening'
import { stubReports } from './stubReports'
import { stubWriting } from './stubWriting'

/** Bọc test của trang cần use case và QueryClient; `auth`, `listening`, `learners`, `reports` và `writing` ghi đè từng hàm khi cần. */
export function TestProviders({
  children,
  auth,
  listening,
  learners,
  reports,
  writing,
  queryClient,
}: {
  children: ReactNode
  auth?: Partial<AuthUseCases>
  listening?: ListeningUseCases
  learners?: Partial<LearnersUseCases>
  reports?: Partial<ReportsUseCases>
  writing?: WritingUseCases
  queryClient?: QueryClient
}) {
  const value: UseCases = {
    auth: {
      login: () => Promise.reject(new Error('login not stubbed')),
      loadSession: () => Promise.resolve(null),
      logout: () => Promise.resolve(),
      ...auth,
    },
    listening: listening ?? stubListening(),
    learners: stubLearners(learners),
    reports: stubReports(reports),
    writing: writing ?? stubWriting(),
    serverClock: { offsetMs: () => 0 },
  }
  return (
    <UseCasesContext.Provider value={value}>
      <QueryClientProvider client={queryClient ?? new QueryClient()}>{children}</QueryClientProvider>
    </UseCasesContext.Provider>
  )
}
