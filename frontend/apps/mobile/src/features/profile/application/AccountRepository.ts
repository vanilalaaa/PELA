/** Đổi email chờ xác minh (Profile.Edit.Email): email mới chỉ có hiệu lực sau khi bấm link gửi tới địa chỉ đó. */
export interface PendingEmailChange {
  pendingEmail: string;
  /** Số giây phải chờ trước khi gửi lại email xác minh (do server trả, không hard-code). */
  resendAfter: number;
}

/**
 * Xác nhận xóa tài khoản (BR-33): mật khẩu, hoặc mã OTP gửi về email với tài khoản Google chưa có mật khẩu (CO-6).
 * Cả hai đi qua `POST /me/reauth` rồi `DELETE /account` kèm `reauthToken`.
 */
export type DeleteConfirmation = { kind: 'password'; password: string } | { kind: 'otp'; code: string };

export interface DeleteResult {
  /** Ngày dữ liệu bị xóa vĩnh viễn (BR-33: trong vòng 30 ngày). */
  deletionDate: string;
}

/**
 * Đổi mật khẩu, đổi email, xóa tài khoản (UC-04) theo openapi: xác thực lại bằng `POST /me/reauth` (mật khẩu hoặc OTP) lấy
 * `reauthToken` dùng một lần, rồi gọi endpoint đích. Lỗi theo khuôn chung: 422 `INVALID_CURRENT_PASSWORD` / `SAME_PASSWORD`
 * / `INVALID_OTP`, 409 `EMAIL_ALREADY_REGISTERED`, 423 `ACCOUNT_LOCKED`, 429 (+ Retry-After).
 */
export interface AccountRepository {
  /** Kiểm mật khẩu hiện tại (bước 1 của 44): xin `reauthToken` cho `change_password`. */
  verifyPassword(currentPassword: string): Promise<void>;
  /** Đổi mật khẩu: 204, giữ phiên hiện tại (không có token mới); 401 về sau xử lý như thường (refresh). */
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<void>;
  /** Xem, gửi lại, hủy đổi email chưa có endpoint (API-67): false thì màn ẩn các nút này. */
  readonly manageEmailChange: boolean;
  getEmailChange(): Promise<PendingEmailChange | null>;
  /** `password` xác thực lại (`change_email`); server trả 202 không body. */
  requestEmailChange(newEmail: string, password: string): Promise<PendingEmailChange>;
  resendEmailChange(): Promise<PendingEmailChange>;
  cancelEmailChange(): Promise<void>;
  /** Số ngày giữ dữ liệu trước khi xóa vĩnh viễn (BR-33: mặc định 30 ngày; API-68). */
  getDeletionRetentionDays(): Promise<number>;
  /** Gửi OTP xác thực lại cho `delete_account` (tài khoản Google chưa có mật khẩu). */
  requestDeleteOtp(): Promise<void>;
  /** Đăng xuất mọi thiết bị, ẩn tài khoản ngay (BR-33). */
  deleteAccount(confirmation: DeleteConfirmation): Promise<DeleteResult>;
}
