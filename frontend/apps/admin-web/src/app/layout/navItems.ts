import { AddressBook, ClockCounterClockwise, Flag, House, Stack, Users } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { NavKey } from './routeHandle'

export interface NavItem {
  key: NavKey
  to: string
  icon: Icon
}

/**
 * Sidebar cố định theo thứ tự SRS (Admin.Navigation.Sidebar), bỏ "Lộ trình" vì UC-18 không làm ở admin-web (quyết định nhóm, GAP-124):
 * 6 mục. "Hồ sơ của tôi" mở từ avatar, không nằm ở đây.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'home', to: '/', icon: House },
  { key: 'learners', to: '/learners', icon: Users },
  { key: 'admins', to: '/admins', icon: AddressBook },
  { key: 'questionBank', to: '/question-bank', icon: Stack },
  { key: 'reports', to: '/reports', icon: Flag },
  { key: 'activityLog', to: '/activity-log', icon: ClockCounterClockwise },
]
