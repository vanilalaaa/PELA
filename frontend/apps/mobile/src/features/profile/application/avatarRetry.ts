import type { AvatarUploadError } from './profileUseCases';

/** Lỗi đổi ảnh đại diện hiện trên màn Sửa hồ sơ: lỗi server khi tải lên, lỗi kiểm ở máy, hoặc chưa có quyền. */
export type AvatarError = AvatarUploadError | 'denied';

/**
 * Ảnh đại diện chờ lưu ở Sửa hồ sơ và câu lỗi ảnh. Chọn ảnh chỉ xem trước; bấm "Lưu thay đổi" mới tải lên (GAP-144).
 * `file` khác null là có ảnh chờ lưu: màn hiện ảnh đó và bật nút Lưu. Tải lên lỗi tạm thời thì giữ ảnh để bấm Lưu lại;
 * lỗi do chính ảnh (sai định dạng, quá lớn, 4xx) thì bỏ ảnh, người dùng phải chọn ảnh khác.
 */
export interface AvatarRetryState<F> {
  error: AvatarError | null;
  file: F | null;
}

export type AvatarRetryEvent<F> =
  /** Ảnh mới đã qua kiểm và nén ở máy: thành ảnh chờ lưu, ẩn câu lỗi cũ. */
  | { type: 'picked'; file: F }
  /** Hủy bộ chọn ảnh: giữ nguyên ảnh chờ lưu và câu lỗi. */
  | { type: 'cancelled' }
  /** Chưa có quyền ảnh/máy ảnh: báo lỗi quyền, giữ ảnh chờ lưu. */
  | { type: 'denied' }
  /** Ảnh mới hỏng ở máy (định dạng, dung lượng, nén lỗi): báo lỗi của ảnh mới, ảnh chờ lưu trước đó (đang hiện) giữ nguyên. */
  | { type: 'localFailed'; reason: AvatarUploadError }
  /** Bấm Lưu, ảnh chờ lưu đã tải lên. */
  | { type: 'sent' }
  /** Bấm Lưu, server từ chối: lỗi tạm thời (`retryable`, xem `canRetryAvatar`) thì giữ ảnh; còn lại thì bỏ. */
  | { type: 'sendFailed'; error: AvatarUploadError; retryable: boolean }
  /** Đóng câu lỗi, ảnh chờ lưu giữ nguyên. */
  | { type: 'dismissed' };

export const AVATAR_RETRY_IDLE = { error: null, file: null } as const;

export function nextAvatarRetry<F>(prev: AvatarRetryState<F>, event: AvatarRetryEvent<F>): AvatarRetryState<F> {
  switch (event.type) {
    case 'picked':
      return { error: null, file: event.file };
    case 'sent':
      return { error: null, file: null };
    case 'cancelled':
      return prev;
    case 'denied':
      return { error: 'denied', file: prev.file };
    case 'localFailed':
      return { error: event.reason, file: prev.file };
    case 'sendFailed':
      return { error: event.error, file: event.retryable ? prev.file : null };
    case 'dismissed':
      return { error: null, file: prev.file };
  }
}
