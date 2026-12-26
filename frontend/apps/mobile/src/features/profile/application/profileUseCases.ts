import type { SnapshotStore } from '../../../core/application/snapshot';
import type { ImageProcessorPort, PickedImage } from '../../../core/application/image';
import type { ProfileRepository } from './ProfileRepository';
import {
  COOLDOWN_ACTIVE,
  USERNAME_TAKEN,
  type AvatarUpload,
  type FieldSaveError,
  type Profile,
  type ProfileField,
} from './types';

/** Profile.Edit.Avatar: JPG/PNG (HEIC của iPhone được nhận vì luôn chuyển sang JPEG), ≤ 5 MB sau khi nén. */
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_MAX_SIDE = 512;
export const AVATAR_JPEG_QUALITY = 0.8;
const AVATAR_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/heic', 'image/heif'];
const AVATAR_EXT = /\.(jpe?g|png|heic|heif)$/i;

/** full_name varchar(100), cùng quy tắc Register. */
export const FULL_NAME_MAX = 100;

const code = (e: unknown) => (e as { code?: string } | null)?.code;
const status = (e: unknown) => (e as { status?: number } | null)?.status;

/** Còn trong thời gian chờ thì trả thời điểm được đổi; đổi được ngay thì null (BR-32, UC-04 E2). */
export function cooldownUntil(nextChangeAt: string | null, now: number): string | null {
  if (!nextChangeAt) return null;
  const t = Date.parse(nextChangeAt);
  return Number.isFinite(t) && t > now ? nextChangeAt : null;
}

/** Trường bị khoá tới lúc nào. Username chưa đặt thì đặt lần đầu không bị khoá. */
export function fieldLockedUntil(profile: Profile, field: ProfileField, now: number): string | null {
  if (field === 'username') return profile.username === null ? null : cooldownUntil(profile.usernameNextChangeAt, now);
  return cooldownUntil(profile.fullNameNextChangeAt, now);
}

export interface ProfileFormValues {
  fullName: string;
  username: string;
}

/** Chỉ các trường đã đổi (so sau khi bỏ khoảng trắng hai đầu). */
export function changedFields(profile: Profile, values: ProfileFormValues): Partial<ProfileFormValues> {
  const out: Partial<ProfileFormValues> = {};
  const name = values.fullName.trim();
  const username = values.username.trim();
  if (name !== profile.fullName) out.fullName = name;
  if (username !== (profile.username ?? '')) out.username = username;
  return out;
}

/**
 * Tên/ID vừa lưu xong, kèm hồ sơ đang hiện lúc bấm Lưu. Đọc lại hồ sơ sau khi lưu có thể lỗi (mất mạng): khi đó màn vẫn
 * giữ đúng hồ sơ cũ, nên so ô nhập và tính khoá trên bản hồ sơ đã gộp giá trị vừa lưu (như `SavedAvatarPreview`).
 */
export interface SavedFieldsPreview {
  profile: Profile;
  values: Partial<ProfileFormValues>;
  savedAt: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Gộp lần lưu mới vào lần trước nếu màn vẫn giữ đúng hồ sơ đó (lưu tên rồi lưu ID khi chưa tải được hồ sơ mới). */
export function mergeSavedFields(prev: SavedFieldsPreview | null, next: SavedFieldsPreview): SavedFieldsPreview {
  if (!prev || prev.profile !== next.profile) return next;
  return { ...next, values: { ...prev.values, ...next.values } };
}

/**
 * Hồ sơ để so ô nhập và tính khoá ở màn 43. Màn vẫn giữ hồ sơ lúc bấm Lưu thì lấy giá trị vừa lưu, và ước thời điểm được
 * đổi lại từ lúc lưu cộng số ngày chờ (BR-32); hồ sơ mới về thì dùng hồ sơ đó.
 */
export function profileWithSavedFields(profile: Profile | null, saved: SavedFieldsPreview | null): Profile | null {
  if (!profile || !saved || saved.profile !== profile) return profile;
  const until = (days: number) => (days > 0 ? new Date(saved.savedAt + days * DAY_MS).toISOString() : null);
  const out = { ...profile };
  if (saved.values.fullName !== undefined) {
    out.fullName = saved.values.fullName;
    out.fullNameNextChangeAt = until(profile.fullNameCooldownDays);
  }
  if (saved.values.username !== undefined) {
    out.username = saved.values.username === '' ? null : saved.values.username;
    out.usernameNextChangeAt = until(profile.usernameCooldownDays);
  }
  return out;
}

/** Trường đổi lần này có bị chờ sau khi lưu không (đặt username lần đầu cũng tính chờ cho lần sau). */
export function cooldownDaysFor(profile: Profile, changes: Partial<ProfileFormValues>): { field: ProfileField; days: number }[] {
  const out: { field: ProfileField; days: number }[] = [];
  if (changes.fullName !== undefined) out.push({ field: 'fullName', days: profile.fullNameCooldownDays });
  if (changes.username !== undefined) out.push({ field: 'username', days: profile.usernameCooldownDays });
  return out;
}

export function mapFieldError(e: unknown): FieldSaveError {
  if (code(e) === COOLDOWN_ACTIVE) {
    const next = (e as { details?: { nextChangeAt?: unknown } }).details?.nextChangeAt;
    return { kind: 'cooldown', nextChangeAt: typeof next === 'string' ? next : null };
  }
  if (code(e) === USERNAME_TAKEN) return { kind: 'taken' };
  if (status(e) === 422) return { kind: 'invalid' };
  if (status(e) === 0) return { kind: 'network' };
  return { kind: 'unknown' };
}

export interface SaveResult {
  saved: ProfileField[];
  errors: Partial<Record<ProfileField, FieldSaveError>>;
}

/** Lưu từng trường riêng (2 endpoint): trường lỗi không chặn trường kia. Không đọc lại hồ sơ. */
export async function saveProfile(repo: ProfileRepository, changes: Partial<ProfileFormValues>): Promise<SaveResult> {
  const result: SaveResult = { saved: [], errors: {} };
  const steps: [ProfileField, (() => Promise<void>) | null][] = [
    ['fullName', changes.fullName !== undefined ? () => repo.updateFullName(changes.fullName as string) : null],
    ['username', changes.username !== undefined ? () => repo.updateUsername(changes.username as string) : null],
  ];
  for (const [field, run] of steps) {
    if (!run) continue;
    try {
      await run();
      result.saved.push(field);
    } catch (e) {
      result.errors[field] = mapFieldError(e);
    }
  }
  return result;
}

/** Kết quả tải ảnh chờ lưu khi bấm Lưu: null khi không có ảnh chờ lưu. */
export type AvatarSaveOutcome = null | { ok: true } | { ok: false; error: AvatarUploadError; retryable: boolean };

export interface EditSaveResult extends SaveResult {
  avatar: AvatarSaveOutcome;
  /**
   * Hồ sơ đọc lại một lần sau khi ghi xong; null khi không lưu được gì, hoặc đã lưu nhưng đọc lại lỗi (vd. mất mạng ngay
   * sau khi ghi). Đọc lại lỗi không làm ảnh, tên hay username thành lưu thất bại.
   */
  profile: Profile | null;
}

/**
 * "Lưu thay đổi" ở 43: tải ảnh chờ lưu (nếu có) trước, rồi lưu từng trường đã đổi, cuối cùng đọc lại hồ sơ một lần.
 * Ảnh lỗi không chặn các trường và ngược lại.
 */
export async function saveEdits(repo: ProfileRepository, changes: Partial<ProfileFormValues>, avatar: AvatarUpload | null): Promise<EditSaveResult> {
  let outcome: AvatarSaveOutcome = null;
  if (avatar) {
    try {
      await repo.uploadAvatar(avatar);
      outcome = { ok: true };
    } catch (e) {
      outcome = { ok: false, error: avatarUploadError(e), retryable: canRetryAvatar(e) };
    }
  }
  const fields = await saveProfile(repo, changes);
  const anySaved = fields.saved.length > 0 || outcome?.ok === true;
  const profile = anySaved ? await repo.getProfile().catch(() => null) : null;
  return { ...fields, profile, avatar: outcome };
}

/** Lỗi server khi tải ảnh đại diện (openapi `POST /account/avatar`): kiểm ở máy đã qua nhưng server vẫn có thể từ chối. */
export type AvatarUploadError = 'format' | 'tooLarge' | 'storage' | 'upload';

export function avatarUploadError(e: unknown): AvatarUploadError {
  switch ((e as { code?: string } | null)?.code) {
    case 'AVATAR_TOO_LARGE':
      return 'tooLarge';
    case 'AVATAR_UNSUPPORTED_TYPE':
      return 'format';
    case 'STORAGE_UNAVAILABLE':
      return 'storage';
    default:
      return 'upload';
  }
}

/**
 * Lỗi tải ảnh có nên cho gửi lại đúng ảnh đó: chỉ lỗi tạm thời (mất mạng, máy chủ 5xx, lưu trữ bận, lỗi không rõ).
 * Mọi lỗi 4xx (ảnh sai định dạng, quá lớn, 403, 422…) thì không, người dùng phải chọn ảnh khác.
 */
export function canRetryAvatar(e: unknown): boolean {
  const status = (e as { status?: unknown } | null)?.status;
  return typeof status !== 'number' || status === 0 || status >= 500;
}

export type AvatarCheck = { ok: true; file: AvatarUpload } | { ok: false; reason: 'format' | 'tooLarge' };

/** Thứ tự: kiểm định dạng → thu nhỏ 512px JPEG 0.8 → kiểm ≤ 5 MB trên file đã nén. Ảnh gốc > 5 MB vẫn nhận. */
export async function prepareAvatar(image: PickedImage, processor: ImageProcessorPort): Promise<AvatarCheck> {
  const typeOk = image.mimeType ? AVATAR_TYPES.includes(image.mimeType.toLowerCase()) : AVATAR_EXT.test(image.uri);
  if (!typeOk) return { ok: false, reason: 'format' };
  const out = await processor.toJpeg(image.uri, AVATAR_MAX_SIDE, AVATAR_JPEG_QUALITY);
  if (out.size > AVATAR_MAX_BYTES) return { ok: false, reason: 'tooLarge' };
  return { ok: true, file: { uri: out.uri, mimeType: 'image/jpeg', size: out.size } };
}

/** Dạng lưu ảnh chụp; dữ liệu hỏng hoặc khuôn cũ → null. */
export function parseProfile(raw: unknown): Profile | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<Profile>;
  if (typeof p.userId !== 'string' || typeof p.fullName !== 'string' || !Array.isArray(p.displayedBadges)) return null;
  if (typeof p.wordsLearned !== 'number' || typeof p.usernameCooldownDays !== 'number') return null;
  return { ...(p as Profile), hasPassword: p.hasPassword ?? true };
}

export interface ProfileUseCases {
  getProfile(): Promise<Profile>;
  /** Ảnh chờ lưu (đã qua `prepareAvatar`) được tải lên cùng lúc bấm Lưu (GAP-144). */
  save(changes: Partial<ProfileFormValues>, avatar: AvatarUpload | null): Promise<EditSaveResult>;
  prepareAvatar(image: PickedImage): Promise<AvatarCheck>;
  snapshots: SnapshotStore<Profile>;
}

export function createProfileUseCases(
  repo: ProfileRepository,
  snapshots: SnapshotStore<Profile>,
  processor: ImageProcessorPort,
): ProfileUseCases {
  return {
    getProfile: () => repo.getProfile(),
    save: (changes, avatar) => saveEdits(repo, changes, avatar),
    prepareAvatar: (image) => prepareAvatar(image, processor),
    snapshots,
  };
}
