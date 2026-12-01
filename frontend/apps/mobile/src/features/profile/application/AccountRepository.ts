/** Đổi email chờ xác minh (Profile.Edit.Email): email mới chỉ có hiệu lực sau khi bấm link gửi tới địa chỉ đó. */
export interface PendingEmailChange {
  pendingEmail: string;
  /** Số giây phải chờ trước khi gửi lại email xác minh (do server trả, không hard-code). */
  resendAfter: number;
}

/** Cặp token mới của thiết bị hiện tại sau khi đổi mật khẩu (server thu hồi phiên các thiết bị khác). */
export interface NewSessionTokens {
  accessToken: string;
  refreshToken: string;
}

/** Xác nhận xóa tài khoản: mật khẩu, hoặc gõ "XÓA" với tài khoản Google chưa có mật khẩu (CO-6). */
export type DeleteConfirmation = { kind: 'password'; password: string } | { kind: 'text'; text: string };

export interface DeleteResult {
  /** Ngày dữ liệu bị xóa vĩnh viễn (BR-33: trong vòng 30 ngày). */
  deletionDate: string;
}

/**
 * API-25 (docs/api-requests.md). Lỗi theo khuôn chung: 422 `INVALID_CURRENT_PASSWORD`, 422 `SAME_PASSWORD`,
 * 409 `EMAIL_TAKEN`, 429 `TOO_MANY_REQUESTS` (+ Retry-After).
 */
export interface AccountRepository {
  /** Kiểm mật khẩu hiện tại (bước 1 của 44). Server vẫn kiểm lại ở `changePassword`. */
  verifyPassword(currentPassword: string): Promise<void>;
  /** Server thu hồi phiên các thiết bị khác và trả token mới cho thiết bị hiện tại (app lưu lại, không bị đăng xuất). */
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<NewSessionTokens>;
  getEmailChange(): Promise<PendingEmailChange | null>;
  requestEmailChange(newEmail: string): Promise<PendingEmailChange>;
  resendEmailChange(): Promise<PendingEmailChange>;
  cancelEmailChange(): Promise<void>;
  /** Số ngày giữ dữ liệu trước khi xóa vĩnh viễn (từ system_setting). */
  getDeletionRetentionDays(): Promise<number>;
  /** Cần xác nhận lại (BR-33): mật khẩu, hoặc chữ XÓA nếu chưa có mật khẩu; đăng xuất mọi thiết bị, ẩn tài khoản ngay. */
  deleteAccount(confirmation: DeleteConfirmation): Promise<DeleteResult>;
}
