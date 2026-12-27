/** Hàng ở màn Cài đặt (Figma 42), theo nhóm. Màn chỉ ánh xạ id → icon, nhãn, giá trị. */
export type SettingsRowId =
  | 'editProfile'
  | 'changePassword'
  | 'changeEmail'
  | 'changeLevel'
  | 'learningProfile'
  | 'notifications'
  | 'inbox'
  | 'blocked'
  | 'rateApp'
  | 'reportProblem'
  | 'help'
  | 'about';

export type SettingsGroupId = 'profile' | 'level' | 'notifications' | 'privacy' | 'support';

export interface SettingsGroupSpec {
  id: SettingsGroupId;
  rows: SettingsRowId[];
}

const GROUPS: readonly SettingsGroupSpec[] = [
  { id: 'profile', rows: ['editProfile', 'changePassword', 'changeEmail'] },
  { id: 'level', rows: ['changeLevel', 'learningProfile'] },
  { id: 'notifications', rows: ['notifications', 'inbox'] },
  { id: 'privacy', rows: ['blocked'] },
  { id: 'support', rows: ['rateApp', 'reportProblem', 'help', 'about'] },
];

/** Hàng cần mật khẩu hiện tại để xác thực lại: server trả 409 PASSWORD_NOT_SET cho tài khoản Google (ADR 0013). */
const NEEDS_PASSWORD: readonly SettingsRowId[] = ['changePassword', 'changeEmail'];

/** Tài khoản Google chưa có mật khẩu (CO-6) thì ẩn Đổi mật khẩu và Đổi email (API-25, API-65). Chưa biết thì vẫn hiện. */
export function settingsGroups(opts: { hasPassword: boolean | undefined }): SettingsGroupSpec[] {
  return GROUPS.map((g) => ({ ...g, rows: g.rows.filter((r) => !NEEDS_PASSWORD.includes(r) || opts.hasPassword !== false) }));
}
