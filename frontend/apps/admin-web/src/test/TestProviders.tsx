import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { AuthUseCases } from '@/features/auth/application/authUseCases'
import { UseCasesContext, type ListeningUseCases, type UseCases, type WritingUseCases } from '@/app/useCases'
import type { LearnersUseCases } from '@/features/learners/application/learnersUseCases'
import type { ReportsUseCases } from '@/features/reports/application/reportsUseCases'
import type { ActivityLogUseCases } from '@/features/activity-log/application/activityLogUseCases'
import type { AdminsUseCases } from '@/features/admins/application/adminsUseCases'
import type { ProfileUseCases } from '@/features/profile/application/profileUseCases'
import { stubActivityLog, stubAdmins, stubAppRatings, stubDashboard, stubProfile } from './stubAdminDirectory'
import type { AppRatingsUseCases, DashboardUseCases } from '@/features/dashboard/application/dashboardUseCases'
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
  activityLog,
  admins,
  profile,
  dashboard,
  appRatings,
  queryClient,
}: {
  children: ReactNode
  auth?: Partial<AuthUseCases>
  listening?: ListeningUseCases
  learners?: Partial<LearnersUseCases>
  reports?: Partial<ReportsUseCases>
  writing?: WritingUseCases
  activityLog?: Partial<ActivityLogUseCases>
  admins?: Partial<AdminsUseCases>
  profile?: Partial<ProfileUseCases>
  dashboard?: Partial<DashboardUseCases>
  appRatings?: Partial<AppRatingsUseCases>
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
    activityLog: stubActivityLog(activityLog),
    admins: stubAdmins(admins),
    profile: stubProfile(profile),
    dashboard: stubDashboard(dashboard),
    appRatings: stubAppRatings(appRatings),
    serverClock: { offsetMs: () => 0 },
  }
  return (
    <UseCasesContext.Provider value={value}>
      <QueryClientProvider client={queryClient ?? new QueryClient()}>{children}</QueryClientProvider>
    </UseCasesContext.Provider>
  )
}
