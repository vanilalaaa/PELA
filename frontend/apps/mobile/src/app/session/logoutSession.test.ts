import { describe, expect, it, vi } from 'vitest';
import { createAuthUseCases } from '../../features/auth/application/authUseCases';
import type { AuthRepository, SessionTokenPort } from '../../features/auth/application/AuthRepository';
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
    async restorePush() {
      calls.push('restorePush');
    },
    signOut: () => void calls.push('signOut'),
  };
  return { d, calls };
}

describe('đăng xuất (Auth.Logout)', () => {
  it('mặc định chỉ thiết bị này: bỏ đăng ký push, thu hồi phiên rồi về màn đăng nhập', async () => {
    const { d, calls } = deps();
    await expect(logoutSession(d)).resolves.toBe('signedOut');
    expect(calls).toEqual(['unregisterPush', 'logout:false', 'signOut']);
  });

  it('chọn đăng xuất trên mọi thiết bị: vẫn bỏ đăng ký push trước, gửi allDevices = true (MultiDevice)', async () => {
    const { d, calls } = deps();
    await expect(logoutSession(d, true)).resolves.toBe('signedOut');
    expect(calls).toEqual(['unregisterPush', 'logout:true', 'signOut']);
  });

  it('chỉ thiết bị này: bước nào lỗi cũng vẫn về màn đăng nhập', async () => {
    for (const fail of ['push', 'logout'] as const) {
      const { d, calls } = deps(fail);
      await expect(logoutSession(d)).rejects.toThrow(fail);
      expect(calls.at(-1)).toBe('signOut');
    }
  });

  it('mọi thiết bị mà server lỗi: không về màn đăng nhập, gửi lại thiết bị cho push, báo allDevicesFailed', async () => {
    const { d, calls } = deps('logout');
    await expect(logoutSession(d, true)).resolves.toBe('allDevicesFailed');
    expect(calls).toEqual(['unregisterPush', 'logout:true', 'restorePush']);
  });

  it('mọi thiết bị mà server lỗi: báo ngay, không chờ gửi lại thiết bị xong', async () => {
    const { d, calls } = deps('logout');
    d.restorePush = () => {
      calls.push('restorePush');
      return new Promise<void>(() => undefined);
    };
    await expect(logoutSession(d, true)).resolves.toBe('allDevicesFailed');
    expect(calls).toEqual(['unregisterPush', 'logout:true', 'restorePush']);
  });

  it('mọi thiết bị: bỏ đăng ký push lỗi thì vẫn gửi lệnh đăng xuất', async () => {
    const { d, calls } = deps('push');
    await expect(logoutSession(d, true)).resolves.toBe('signedOut');
    expect(calls).toEqual(['unregisterPush', 'logout:true', 'signOut']);
  });

  it('nối với auth.logout thật: POST /auth/logout (allDevices) lỗi thì giữ token và không về màn đăng nhập', async () => {
    let tokens: { accessToken: string; refreshToken: string } | null = { accessToken: 'a', refreshToken: 'r' };
    const store: SessionTokenPort = {
      get: async () => tokens,
      set: async (t) => {
        tokens = t;
      },
      clear: async () => {
        tokens = null;
      },
    };
    for (const error of [new Error('Network request failed'), Object.assign(new Error('timeout'), { status: 0 }), Object.assign(new Error('5xx'), { status: 503 })]) {
      const repo = { logout: vi.fn(() => Promise.reject(error)) } as unknown as AuthRepository;
      const auth = createAuthUseCases(repo, store);
      const signOut = vi.fn();
      const outcome = await logoutSession(
        { unregisterPush: async () => undefined, logout: (all) => auth.logout(all), restorePush: async () => undefined, signOut },
        true,
      );
      expect(outcome).toBe('allDevicesFailed');
      expect(signOut).not.toHaveBeenCalled();
      expect(tokens).not.toBeNull();
    }
  });
});
