import { create } from 'zustand'

/** Hồ sơ Admin đang đăng nhập (GET /admin/me). */
export interface AdminSession {
  adminId: string
  fullName: string
  email: string
  avatarUrl: string | null
}

/**
 * - checking: đang khôi phục phiên khi mở app (GET /admin/me)
 * - error: không kiểm tra được vì mất mạng hoặc lỗi máy chủ (giữ token, cho Thử lại)
 * - signedOut: chưa đăng nhập hoặc đã đăng xuất
 * - signedIn: Admin đang hoạt động
 * - forbidden: đăng nhập được nhưng không phải Admin đang hoạt động (UC-15 E2) → /403
 */
export type SessionStatus = 'checking' | 'error' | 'signedOut' | 'signedIn' | 'forbidden'

/** Thông báo hiện ở /login sau khi bị đăng xuất không chủ ý. */
export type SessionNotice = 'expired' | 'inactive' | null

interface SessionState {
  status: SessionStatus
  me: AdminSession | null
  notice: SessionNotice
  /** Tăng mỗi lần cần kiểm tra lại phiên (nút Thử lại); SessionBridge theo dõi giá trị này. */
  checkId: number
  signIn: (me: AdminSession) => void
  signOut: (notice?: SessionNotice) => void
  forbid: () => void
  failCheck: () => void
  recheck: () => void
  clearNotice: () => void
  /** Cập nhật hồ sơ đang hiện ở Topbar sau khi Admin đổi họ tên hoặc ảnh (Hồ sơ của tôi). */
  patchMe: (patch: Partial<Pick<AdminSession, 'fullName' | 'avatarUrl'>>) => void
}

/** Zustand chỉ giữ phiên đăng nhập (và ngôn ngữ sau này), không giữ dữ liệu máy chủ (đó là việc của TanStack Query). */
export const useSession = create<SessionState>((set) => ({
  status: 'checking',
  me: null,
  notice: null,
  checkId: 0,
  signIn: (me) => set({ status: 'signedIn', me, notice: null }),
  signOut: (notice = null) => set({ status: 'signedOut', me: null, notice }),
  forbid: () => set({ status: 'forbidden', me: null, notice: null }),
  failCheck: () => set({ status: 'error', me: null }),
  recheck: () => set((s) => ({ status: 'checking', checkId: s.checkId + 1 })),
  clearNotice: () => set({ notice: null }),
  patchMe: (patch) => set((s) => (s.me ? { me: { ...s.me, ...patch } } : {})),
}))
