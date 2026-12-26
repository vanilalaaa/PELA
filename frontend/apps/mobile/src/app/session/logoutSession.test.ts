import { describe, expect, it } from 'vitest';
import { logoutSession, type LogoutSessionDeps } from './logoutSession';

function deps(fail?: 'push' | 'logout') {
  const calls: string[] = [];
  const d: LogoutSessionDeps = {
    async unregisterPush() {
      calls.push('unregisterPush');
      if (fail === 'push') throw new Error('push');
    },
    async logout(allDevices) {
      calls.push(`logout:${allDevices}`);
      if (fail === 'logout') throw new Error('logout');
    },
    signOut: () => void calls.push('signOut'),
  };
  return { d, calls };
}

describe('đăng xuất (Auth.Logout)', () => {
  it('mặc định chỉ thiết bị này: bỏ đăng ký push, thu hồi phiên rồi về màn đăng nhập', async () => {
    const { d, calls } = deps();
    await logoutSession(d);
    expect(calls).toEqual(['unregisterPush', 'logout:false', 'signOut']);
  });

  it('chọn đăng xuất trên mọi thiết bị: vẫn bỏ đăng ký push trước, gửi allDevices = true (MultiDevice)', async () => {
    const { d, calls } = deps();
    await logoutSession(d, true);
    expect(calls).toEqual(['unregisterPush', 'logout:true', 'signOut']);
  });

  it('bước nào lỗi cũng vẫn về màn đăng nhập', async () => {
    for (const fail of ['push', 'logout'] as const) {
      const { d, calls } = deps(fail);
      await expect(logoutSession(d, true)).rejects.toThrow(fail);
      expect(calls.at(-1)).toBe('signOut');
    }
  });
});
