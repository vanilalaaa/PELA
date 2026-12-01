import { create } from 'zustand'

/** Hồ sơ Admin đang đăng nhập (đợt 2 lấy từ /admin/me; đợt 1 chỉ có phiên giả khi chạy mock). */
export interface AdminSession {
  adminId: string
  fullName: string
  email: string
  avatarUrl: string | null
}

interface SessionState {
  me: AdminSession | null
  setMe: (me: AdminSession | null) => void
  signOut: () => void
}

/** Zustand chỉ giữ phiên đăng nhập (và ngôn ngữ sau này), không giữ dữ liệu máy chủ (đó là việc của TanStack Query). */
export const useSession = create<SessionState>((set) => ({
  me: null,
  setMe: (me) => set({ me }),
  signOut: () => set({ me: null }),
}))
