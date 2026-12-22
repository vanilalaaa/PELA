import type { AppRatingsUseCases, DashboardUseCases } from '@/features/dashboard/application/dashboardUseCases'
import type { ActivityLogUseCases } from '@/features/activity-log/application/activityLogUseCases'
import type { AdminsUseCases } from '@/features/admins/application/adminsUseCases'
import type { ProfileUseCases } from '@/features/profile/application/profileUseCases'

const notStubbed = (name: string) => () => Promise.reject(new Error(`${name} not stubbed`))

export const stubActivityLog = (overrides: Partial<ActivityLogUseCases> = {}): ActivityLogUseCases => ({
  capabilities: { actionGroupFilter: false },
  list: notStubbed('activityLog.list'),
  admins: notStubbed('activityLog.admins'),
  ...overrides,
})

export const stubAdmins = (overrides: Partial<AdminsUseCases> = {}): AdminsUseCases => ({
  list: notStubbed('admins.list'),
  detail: notStubbed('admins.detail'),
  ...overrides,
})

export const stubProfile = (overrides: Partial<ProfileUseCases> = {}): ProfileUseCases => ({
  load: notStubbed('profile.load'),
  saveName: notStubbed('profile.saveName'),
  changeAvatar: notStubbed('profile.changeAvatar'),
  ...overrides,
})

export const stubDashboard = (overrides: Partial<DashboardUseCases> = {}): DashboardUseCases => ({
  get: notStubbed('dashboard.get'),
  ...overrides,
})

export const stubAppRatings = (overrides: Partial<AppRatingsUseCases> = {}): AppRatingsUseCases => ({
  capabilities: { starsFilter: false, weekRange: false, reviewer: false },
  list: notStubbed('appRatings.list'),
  ...overrides,
})
