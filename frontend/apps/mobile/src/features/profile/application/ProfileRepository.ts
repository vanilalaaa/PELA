import type { AvatarUpload, Profile } from './types';

/**
 * API-13 (docs/api-requests.md). Lỗi theo khuôn chung: 409 COOLDOWN_ACTIVE / USERNAME_TAKEN, 422 VALIDATION_FAILED.
 * Lệnh ghi chỉ báo lỗi của chính lệnh đó, không tự đọc lại hồ sơ: ghi xong mà đọc lại lỗi (mất mạng) thì vẫn là đã lưu.
 */
export interface ProfileRepository {
  getProfile(): Promise<Profile>;
  updateFullName(fullName: string): Promise<void>;
  updateUsername(username: string): Promise<void>;
  uploadAvatar(file: AvatarUpload): Promise<void>;
}
