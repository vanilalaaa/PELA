import { describe, expect, it, vi } from 'vitest';
import type { AuthRepository, SessionTokenPort } from './AuthRepository';
import { createAuthUseCases } from './authUseCases';
import { GoogleSignInError, type GoogleIdentityPort } from './GoogleIdentityPort';
import type { AuthTokens, Me } from './types';

const ME = { userId: 'u1', email: 'a@b.c', fullName: 'A', role: 'learner', status: 'active', timezone: 'Asia/Ho_Chi_Minh' } as Me;
const TOKENS = { accessToken: 'a', refreshToken: 'r' };

/** Nơi lưu token giả trong bộ nhớ (test không import infrastructure). */
function createMemoryTokenStore(initial: AuthTokens | null = null): SessionTokenPort {
  let current = initial;
  return {
    get: async () => current,
    set: async (t) => {
      current = t;
    },
    clear: async () => {
      current = null;
    },
  };
}

function repo(over: Partial<AuthRepository> = {}): AuthRepository {
  return {
    register: vi.fn(),
    login: vi.fn(async () => TOKENS),
    socialLogin: vi.fn(async () => TOKENS),
    logout: vi.fn(async () => undefined),
    getMe: vi.fn(async () => ME),
    requestPasswordReset: vi.fn(),
    verifyPasswordOtp: vi.fn(),
    resetPassword: vi.fn(),
    ...over,
  };
}

describe('auth use cases', () => {
  it('login lưu token rồi trả /me', async () => {
    const tokens = createMemoryTokenStore();
    const auth = createAuthUseCases(repo(), tokens);
    expect(await auth.login({ email: 'a@b.c', password: 'Abcdef12' })).toEqual(ME);
    expect(await tokens.get()).toEqual(TOKENS);
  });
  it('login truyền chế độ ghi nhớ xuống nơi lưu token', async () => {
    const set = vi.fn(async () => undefined);
    const tokens: SessionTokenPort = { get: async () => null, set, clear: async () => undefined };
    const auth = createAuthUseCases(repo(), tokens);
    await auth.login({ email: 'a@b.c', password: 'Abcdef12' }, { remember: false });
    expect(set).toHaveBeenLastCalledWith(TOKENS, { persist: false });
    await auth.login({ email: 'a@b.c', password: 'Abcdef12' });
    expect(set).toHaveBeenLastCalledWith(TOKENS, { persist: true });
  });
  it('login sai → không lưu token', async () => {
    const tokens = createMemoryTokenStore();
    const auth = createAuthUseCases(repo({ login: () => Promise.reject(new Error('INVALID_CREDENTIALS')) }), tokens);
    await expect(auth.login({ email: 'a@b.c', password: 'x' })).rejects.toThrow();
    expect(await tokens.get()).toBeNull();
  });
  it('logout xoá token khi server ok', async () => {
    const tokens = createMemoryTokenStore(TOKENS);
    await createAuthUseCases(repo(), tokens).logout();
    expect(await tokens.get()).toBeNull();
  });
  it('logout vẫn xoá token và không ném lỗi khi server lỗi / mất mạng', async () => {
    const tokens = createMemoryTokenStore(TOKENS);
    const auth = createAuthUseCases(repo({ logout: () => Promise.reject(new Error('offline')) }), tokens);
    await expect(auth.logout()).resolves.toBeUndefined();
    expect(await tokens.get()).toBeNull();
  });
  it('restoreSession: không token → null, không gọi /me', async () => {
    const r = repo();
    expect(await createAuthUseCases(r, createMemoryTokenStore()).restoreSession()).toBeNull();
    expect(r.getMe).not.toHaveBeenCalled();
  });
});

function google(over: Partial<GoogleIdentityPort> = {}): GoogleIdentityPort {
  return { signIn: vi.fn(async () => ({ kind: 'success' as const, idToken: 'id-token' })), signOut: vi.fn(async () => undefined), ...over };
}

describe('đăng nhập Google (UC-01 3.0)', () => {
  it('lấy ID token, đổi phiên qua /auth/social-login, lưu token theo ghi nhớ rồi trả /me', async () => {
    const r = repo();
    const set = vi.fn(async () => undefined);
    const auth = createAuthUseCases(r, { get: async () => null, set, clear: async () => undefined }, google());
    expect(auth.googleAvailable).toBe(true);
    expect(await auth.loginWithGoogle()).toEqual(ME);
    expect(r.socialLogin).toHaveBeenCalledWith({ provider: 'google', idToken: 'id-token' });
    expect(set).toHaveBeenLastCalledWith(TOKENS, { persist: true });
    await auth.loginWithGoogle({ remember: false });
    expect(set).toHaveBeenLastCalledWith(TOKENS, { persist: false });
  });

  it('người dùng hủy → null, không gọi server, không lưu token', async () => {
    const r = repo();
    const tokens = createMemoryTokenStore();
    const auth = createAuthUseCases(r, tokens, google({ signIn: async () => ({ kind: 'cancelled' }) }));
    expect(await auth.loginWithGoogle()).toBeNull();
    expect(r.socialLogin).not.toHaveBeenCalled();
    expect(await tokens.get()).toBeNull();
  });

  it('lỗi Google hoặc server từ chối token → ném lỗi, không lưu token', async () => {
    const tokens = createMemoryTokenStore();
    const playServices = createAuthUseCases(repo(), tokens, google({ signIn: () => Promise.reject(new GoogleSignInError('playServices')) }));
    await expect(playServices.loginWithGoogle()).rejects.toMatchObject({ kind: 'playServices' });
    const rejected = createAuthUseCases(
      repo({ socialLogin: () => Promise.reject(Object.assign(new Error('x'), { status: 401, code: 'INVALID_SOCIAL_TOKEN' })) }),
      tokens,
      google(),
    );
    await expect(rejected.loginWithGoogle()).rejects.toMatchObject({ code: 'INVALID_SOCIAL_TOKEN' });
    expect(await tokens.get()).toBeNull();
  });

  it('không cấu hình Google: googleAvailable false, gọi thì lỗi config; signOutGoogle không ném lỗi', async () => {
    const auth = createAuthUseCases(repo(), createMemoryTokenStore());
    expect(auth.googleAvailable).toBe(false);
    await expect(auth.loginWithGoogle()).rejects.toMatchObject({ kind: 'config' });
    await expect(auth.signOutGoogle()).resolves.toBeUndefined();
    const failing = createAuthUseCases(repo(), createMemoryTokenStore(), google({ signOut: () => Promise.reject(new Error('x')) }));
    await expect(failing.signOutGoogle()).resolves.toBeUndefined();
  });
});

describe('/me hỏng sau khi đã lưu token: xóa phiên dở dang', () => {
  const failingMe = () => Promise.reject(Object.assign(new Error('x'), { status: 401, code: 'INVALID_TOKEN' }));
  it('đăng nhập email: lỗi ném ra, không còn token lưu', async () => {
    const tokens = createMemoryTokenStore();
    const auth = createAuthUseCases(repo({ getMe: failingMe }), tokens);
    await expect(auth.login({ email: 'a@b.c', password: 'Abcdef12' })).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    expect(await tokens.get()).toBeNull();
  });
  it('đăng nhập Google: lỗi ném ra, không còn token lưu', async () => {
    const tokens = createMemoryTokenStore();
    const auth = createAuthUseCases(repo({ getMe: failingMe }), tokens, google());
    await expect(auth.loginWithGoogle()).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    expect(await tokens.get()).toBeNull();
  });
});

