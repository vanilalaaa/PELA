import { FULL_NAME_MAX } from './profileSchema'
import type { ProfilePort } from './ports'
import type { MyProfile } from './types'

export interface ProfileUseCases {
  load(adminId: string): Promise<MyProfile>
  /** Họ tên đã trim; rỗng hoặc quá dài thì ném lỗi trước khi gọi server (form đã chặn, đây là lớp phòng thủ). */
  saveName(fullName: string): Promise<{ fullName: string }>
  /** Không kiểm định dạng hay dung lượng ở client: server trả `AVATAR_UNSUPPORTED_TYPE`, `AVATAR_TOO_LARGE` (API: details.maxBytes). */
  changeAvatar(file: Blob): Promise<{ avatarUrl: string | null }>
}

export function createProfileUseCases(port: ProfilePort): ProfileUseCases {
  return {
    load: (adminId) => port.get(adminId),
    saveName(fullName) {
      const name = fullName.trim()
      if (name === '' || name.length > FULL_NAME_MAX) throw new Error('Invalid full name')
      return port.updateName(name)
    },
    changeAvatar: (file) => port.uploadAvatar(file),
  }
}
