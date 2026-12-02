import type { AdminMe } from '@/features/auth/application/types'
import type { AdminSession } from './sessionStore'

export const toSession = (me: AdminMe): AdminSession => ({ adminId: me.userId, fullName: me.fullName, email: me.email, avatarUrl: me.avatarUrl })
