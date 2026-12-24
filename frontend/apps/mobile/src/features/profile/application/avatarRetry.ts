import type { AvatarUploadError } from './profileUseCases';

/** Lỗi đổi ảnh đại diện hiện trên màn Sửa hồ sơ: lỗi server khi tải lên, lỗi kiểm ở máy, hoặc chưa có quyền. */
export type AvatarError = AvatarUploadError | 'denied';

/**
 * Câu lỗi ảnh đang hiện và ảnh được giữ để "Thử lại" gửi lại. `file` khác null thì màn có nút Thử lại; nút luôn gửi
 * đúng ảnh này nên không được để một ảnh cũ đi kèm lỗi của ảnh mới (review #55).
 */
export interface AvatarRetryState<F> {
  error: AvatarError | null;
  file: F | null;
}

export type AvatarRetryEvent<F> =
  /** Đã chọn được ảnh mới: bỏ ảnh cũ ngay, trước mọi bước kiểm định dạng, dung lượng, nén. */
  | { type: 'picked' }
  /** Hủy bộ chọn ảnh: giữ nguyên câu lỗi và nút Thử lại của ảnh cũ. */
  | { type: 'cancelled' }
  /** Chưa có quyền ảnh/máy ảnh: báo lỗi quyền, không đổi ảnh đang giữ. */
  | { type: 'denied' }
  /** Ảnh mới hỏng ở máy (định dạng, dung lượng, nén lỗi): không có gì để gửi lại. */
  | { type: 'localFailed'; reason: AvatarUploadError }
  /** Bắt đầu gửi lại ảnh đang giữ. */
  | { type: 'retrying' }
  | { type: 'sent' }
  /** Server từ chối: lỗi tạm thời (`retryable`, xem `canRetryAvatar`) thì giữ đúng ảnh vừa gửi; còn lại thì bỏ. */
  | { type: 'sendFailed'; file: F; error: AvatarUploadError; retryable: boolean }
  /** Đóng câu lỗi. */
  | { type: 'dismissed' };

export const AVATAR_RETRY_IDLE = { error: null, file: null } as const;

export function nextAvatarRetry<F>(prev: AvatarRetryState<F>, event: AvatarRetryEvent<F>): AvatarRetryState<F> {
  switch (event.type) {
    case 'picked':
    case 'sent':
    case 'dismissed':
      return { error: null, file: null };
    case 'cancelled':
      return prev;
    case 'denied':
      return { error: 'denied', file: prev.file };
    case 'localFailed':
      return { error: event.reason, file: null };
    case 'retrying':
      return { error: null, file: prev.file };
    case 'sendFailed':
      return { error: event.error, file: event.retryable ? event.file : null };
  }
}
