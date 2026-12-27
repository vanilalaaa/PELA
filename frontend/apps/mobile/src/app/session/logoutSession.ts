/** Phụ thuộc của đăng xuất, tách khỏi React để test thứ tự các bước. */
export interface LogoutSessionDeps {
  /** Báo server thôi gửi push về máy này (DELETE /devices) và xóa thông báo PELA trên khay. Lỗi không chặn đăng xuất. */
  unregisterPush(): Promise<void>;
  /** Thu hồi phiên phía server (POST /auth/logout) và xóa token trên máy. Với `allDevices`, server lỗi thì ném và giữ token. */
  logout(allDevices: boolean): Promise<void>;
  /** Gửi lại thiết bị đã bỏ đăng ký ở bước đầu, khi phiên được giữ lại vì đăng xuất mọi thiết bị lỗi. */
  restorePush(): Promise<void>;
  /** Về màn đăng nhập. */
  signOut(): void;
}

/** `allDevicesFailed`: server chưa đăng xuất được các máy khác, máy này vẫn giữ phiên để thử lại. */
export type LogoutOutcome = 'signedOut' | 'allDevicesFailed';

/**
 * Đăng xuất (UC-01 Auth.Logout): bỏ đăng ký push khi còn token phiên, rồi thu hồi phiên. `allDevices` chỉ bật khi người dùng
 * chọn "Đăng xuất trên mọi thiết bị" (Auth.Logout.MultiDevice); mặc định các thiết bị khác giữ phiên.
 * - Chỉ máy này: lỗi ở bước nào thì vẫn về màn đăng nhập.
 * - Mọi thiết bị: server lỗi (mất mạng, hết giờ, 5xx) thì không về màn đăng nhập, trả ngay `allDevicesFailed` để hộp đăng
 *   xuất báo người dùng thử lại, và gửi lại thiết bị cho push ở nền (không chờ).
 */
export async function logoutSession(deps: LogoutSessionDeps, allDevices = false): Promise<LogoutOutcome> {
  if (!allDevices) {
    try {
      await deps.unregisterPush();
      await deps.logout(false);
    } finally {
      deps.signOut();
    }
    return 'signedOut';
  }
  await deps.unregisterPush().catch(() => undefined);
  try {
    await deps.logout(true);
  } catch {
    // Báo người dùng ngay; gửi lại thiết bị chạy nền, không chờ.
    void deps.restorePush().catch(() => undefined);
    return 'allDevicesFailed';
  }
  deps.signOut();
  return 'signedOut';
}
