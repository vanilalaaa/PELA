import { describe, expect, it } from 'vitest';
import { settingsGroups } from './settingsRows';

const ids = (hasPassword: boolean | undefined) => settingsGroups({ hasPassword }).flatMap((g) => g.rows);

describe('settingsGroups', () => {
  it('đủ 5 nhóm theo Figma 42, Hộp thư nằm trong nhóm Thông báo', () => {
    const groups = settingsGroups({ hasPassword: true });
    expect(groups.map((g) => g.id)).toEqual(['profile', 'level', 'notifications', 'privacy', 'support']);
    expect(groups.find((g) => g.id === 'notifications')?.rows).toEqual(['notifications', 'inbox']);
    // Hồ sơ học tập ngay dưới Đổi cấp bậc (Onboarding.Profile.Store).
    expect(groups.find((g) => g.id === 'level')?.rows).toEqual(['changeLevel', 'learningProfile']);
    expect(groups.find((g) => g.id === 'support')?.rows).toEqual(['rateApp', 'reportProblem', 'help', 'about']);
  });

  it('tài khoản Google chưa có mật khẩu: ẩn Đổi mật khẩu (CO-6)', () => {
    expect(ids(false)).not.toContain('changePassword');
    expect(ids(false)).not.toContain('changeEmail');
    expect(ids(true)).toContain('changeEmail');
    expect(ids(undefined)).toContain('changeEmail');
    expect(ids(true)).toContain('changePassword');
    expect(ids(undefined)).toContain('changePassword');
  });
});
