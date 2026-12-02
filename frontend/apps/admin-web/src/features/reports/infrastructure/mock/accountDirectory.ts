/**
 * Nguồn thông tin người dùng cho server giả Report: tên, trạng thái hiện tại và đình chỉ. Trong app, `app/reportsWiring.ts`
 * nối vào mock Tài khoản người học nên hai trang luôn khớp (đình chỉ ở Report thì trang Tài khoản thấy ngay). Khi mock Report chạy
 * riêng (test của feature) dùng `createFixtureDirectory`.
 */
export interface DirectoryEntry {
  userId: string
  fullName: string
  username: string | null
  avatarUrl: string | null
  status: 'active' | 'suspended' | 'pending_deletion'
  /** Chỉ khi `suspended`; null = vĩnh viễn. */
  suspendedUntil: string | null
}

export type DirectorySuspend = 'ok' | 'already_suspended' | 'pending_deletion' | 'not_found'

export interface AccountDirectory {
  /** Null = tài khoản đã xóa hẳn (hoặc không tồn tại). */
  lookup(userId: string): Promise<DirectoryEntry | null>
  suspend(userId: string, spec: { days: number | null; reason: string }): Promise<DirectorySuspend>
}
