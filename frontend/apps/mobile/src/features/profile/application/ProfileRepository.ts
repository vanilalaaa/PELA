import type { AvatarUpload, Profile } from './types';

/** API-13 (docs/api-requests.md). Lỗi theo khuôn chung: 409 COOLDOWN_ACTIVE / USERNAME_TAKEN, 422 VALIDATION_FAILED. */
export interface ProfileRepository {
  getProfile(): Promise<Profile>;
  updateFullName(fullName: string): Promise<Profile>;
  updateUsername(username: string): Promise<Profile>;
  uploadAvatar(file: AvatarUpload): Promise<Profile>;
}
