/** Phụ thuộc của đăng xuất, tách khỏi React để test thứ tự các bước. */
export interface LogoutSessionDeps {
  /** Báo server thôi gửi push về máy này (DELETE /devices) và xóa thông báo PELA trên khay. Lỗi không chặn đăng xuất. */
  unregisterPush(): Promise<void>;
  /** Thu hồi phiên phía server (POST /auth/logout) và xóa token trên máy. */
  logout(allDevices: boolean): Promise<void>;
  /** Về màn đăng nhập. */
  signOut(): void;
}

/**
 * Đăng xuất (UC-01 Auth.Logout): bỏ đăng ký push khi còn token phiên, rồi thu hồi phiên. `allDevices` chỉ bật khi người dùng
 * chọn "Đăng xuất trên mọi thiết bị" (Auth.Logout.MultiDevice); mặc định các thiết bị khác giữ phiên. Lỗi ở bước nào thì vẫn
 * về màn đăng nhập.
 */
export async function logoutSession(deps: LogoutSessionDeps, allDevices = false): Promise<void> {
  try {
    await deps.unregisterPush();
    await deps.logout(allDevices);
  } finally {
    deps.signOut();
  }
}
