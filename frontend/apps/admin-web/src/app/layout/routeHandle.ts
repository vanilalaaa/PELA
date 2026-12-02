/** Mục Sidebar (khóa trong vi.json: nav.<key>), theo thứ tự SRS Admin.Navigation.Sidebar. */
export type NavKey = 'home' | 'learners' | 'admins' | 'roadmap' | 'questionBank' | 'reports' | 'activityLog'

/**
 * Dữ liệu gắn vào mỗi route (`handle`): khóa chữ của tiêu đề trang (vi.json), mục Sidebar được tô
 * (không có = không tô mục nào, vd. Hồ sơ của tôi) và khóa chữ của nhóm trong breadcrumb.
 */
export interface RouteHandle {
  titleKey: string
  nav?: NavKey
  /** Trang con của một mục (hiện "Mục cha › Trang con" ở Topbar); trang cấp một không hiện đường dẫn. */
  child?: boolean
}

export const isRouteHandle = (h: unknown): h is RouteHandle => typeof h === 'object' && h !== null && 'titleKey' in h
