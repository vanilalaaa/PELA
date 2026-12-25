import { describe, expect, it } from 'vitest';
import learnersAdmin from '@pela/fixtures/mock/learners-admin.json';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { createApiAuthRepository } from '../ApiAuthRepository';
import { createAuthUseCases } from '../../application';
import { AUTH_FIXTURE, registerAuthHandlers } from './authHandlers';
import { createMockGoogleIdentity, type MockGoogleCase } from './mockGoogleIdentity';

const NOW = Date.parse('2026-12-10T08:00:00Z');

function setup(deletionScheduledAt?: string) {
  const server = createFakeServer({ now: () => NOW });
  registerAuthHandlers(server, { deletionScheduledAt: deletionScheduledAt ? async () => deletionScheduledAt : undefined });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  return { server, tokenStore, repo: createApiAuthRepository(client) };
}

describe('server giả: auth (ApiAuthRepository)', () => {
  it('người học mặc định là learner 1 của seed (learners-admin.json)', () => {
    const seed = learnersAdmin.seed.find((l) => l.n === 1)!;
    expect(AUTH_FIXTURE.me).toMatchObject({
      userId: 'de5e0000-0000-4000-8000-000000000001',
      email: 'learner1@pela.local',
      fullName: seed.fullName,
      username: seed.username,
      cefrLevel: seed.cefrLevel,
    });
  });

  it('đăng nhập → token, /me trả learner 1; sai mật khẩu → 401 INVALID_CREDENTIALS', async () => {
    const { repo, tokenStore } = setup();
    const tokens = await repo.login({ email: 'Ai@Do.vn', password: 'Abcdef12' });
    expect(Object.keys(tokens).sort()).toEqual(['accessToken', 'refreshToken']);
    await tokenStore.set(tokens);
    expect(await repo.getMe()).toEqual(AUTH_FIXTURE.me);
    await expect(repo.login({ email: 'a@b.c', password: 'WrongPass1' })).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('/me lấy username đã sửa ở Hồ sơ nếu có', async () => {
    const server = createFakeServer({ now: () => NOW });
    registerAuthHandlers(server, { username: async () => 'ten_moi' });
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    const repo = createApiAuthRepository(client);
    await tokenStore.set(await repo.login({ email: 'a@b.c', password: 'Abcdef12' }));
    expect((await repo.getMe()).username).toBe('ten_moi');
  });

  it('/me lấy họ tên đã sửa ở Hồ sơ nếu có (một nguồn tên cho /me, Hồ sơ, Xếp hạng)', async () => {
    const server = createFakeServer({ now: () => NOW });
    registerAuthHandlers(server, { fullName: async () => 'Tên Đã Sửa' });
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    const repo = createApiAuthRepository(client);
    await tokenStore.set(await repo.login({ email: 'a@b.c', password: 'Abcdef12' }));
    expect((await repo.getMe()).fullName).toBe('Tên Đã Sửa');
  });

  it('chưa đăng nhập: /me → 401', async () => {
    await expect(setup().repo.getMe()).rejects.toMatchObject({ status: 401 });
  });

  it.each([
    ['locked@example.com', 423, 'ACCOUNT_LOCKED'],
    ['unverified@example.com', 403, 'EMAIL_NOT_VERIFIED'],
    ['suspended@example.com', 403, 'ACCOUNT_SUSPENDED'],
    ['banned@example.com', 403, 'ACCOUNT_SUSPENDED'],
    ['deleting@example.com', 403, 'ACCOUNT_PENDING_DELETION'],
  ])('email lỗi mẫu %s → %i %s', async (email, status, code) => {
    await expect(setup().repo.login({ email, password: 'Abcdef12' })).rejects.toMatchObject({ status, code });
  });

  it('khoá đăng nhập trả lockedUntil = bây giờ + 15 phút; đình chỉ vĩnh viễn có suspendedUntil null', async () => {
    const { repo } = setup();
    await expect(repo.login({ email: 'locked@example.com', password: 'x' })).rejects.toMatchObject({
      details: { lockedUntil: new Date(NOW + 15 * 60_000).toISOString() },
    });
    await expect(repo.login({ email: 'banned@example.com', password: 'x' })).rejects.toMatchObject({ details: { suspendedUntil: null } });
  });

  it('tài khoản đã yêu cầu xóa → 403 ACCOUNT_PENDING_DELETION khi đăng nhập lại', async () => {
    await expect(setup('2027-01-09T00:00:00Z').repo.login({ email: 'learner1@pela.local', password: 'Abcdef12' })).rejects.toMatchObject({
      status: 403,
      code: 'ACCOUNT_PENDING_DELETION',
      details: { deletionScheduledAt: '2027-01-09T00:00:00Z' },
    });
  });

  it('đăng ký → unverified; email đã dùng → 409 EMAIL_ALREADY_REGISTERED', async () => {
    const { repo } = setup();
    const input = { fullName: 'Lan', email: ' Lan@Pela.vn ', password: 'Abcdef12', confirmPassword: 'Abcdef12' };
    await expect(repo.register(input)).resolves.toMatchObject({ email: 'lan@pela.vn', status: 'unverified' });
    await expect(repo.register({ ...input, email: 'taken@example.com' })).rejects.toMatchObject({ status: 409, code: 'EMAIL_ALREADY_REGISTERED' });
  });

  it('quên mật khẩu: 503 khi dịch vụ bận, mã sai/hết hạn, hạn ngắn, token hỏng, trùng mật khẩu', async () => {
    const { repo } = setup();
    await expect(repo.requestPasswordReset('busy@example.com')).rejects.toMatchObject({ status: 503, code: 'AUTH_PROVIDER_UNAVAILABLE' });
    await expect(repo.requestPasswordReset('learner1@pela.local')).resolves.toBeUndefined();
    await expect(repo.verifyPasswordOtp('learner1@pela.local', '000000')).rejects.toMatchObject({ status: 422, code: 'INVALID_OTP' });
    await expect(repo.verifyPasswordOtp('expired@example.com', '123456')).rejects.toMatchObject({ code: 'INVALID_OTP' });
    await expect(repo.verifyPasswordOtp('learner1@pela.local', '123456')).resolves.toMatchObject({ expiresInSec: 600 });
    await expect(repo.verifyPasswordOtp('shortreset@example.com', '123456')).resolves.toMatchObject({ expiresInSec: 20 });
    const broken = await repo.verifyPasswordOtp('resetfail@example.com', '123456');
    const reset = (resetToken: string, newPassword: string) => repo.resetPassword({ resetToken, newPassword, confirmPassword: newPassword });
    await expect(reset(broken.resetToken, 'Abcdef12')).rejects.toMatchObject({ status: 401, code: 'INVALID_RESET_TOKEN' });
    await expect(reset('token', 'SamePass1')).rejects.toMatchObject({ status: 422, code: 'SAME_PASSWORD' });
    await expect(reset('token', 'Abcdef12')).resolves.toBeUndefined();
  });

  it('đăng xuất thiết bị này thu hồi access token; đăng xuất mọi thiết bị thu hồi cả refresh token', async () => {
    const { repo, server, tokenStore } = setup();
    const first = await repo.login({ email: 'a@b.c', password: 'Abcdef12' });
    await tokenStore.set(first);
    await repo.logout(false);
    expect(server.sessions.userOf(first.accessToken)).toBeNull();
    expect(server.sessions.rotate(first.refreshToken)).not.toBeNull();

    const second = await repo.login({ email: 'a@b.c', password: 'Abcdef12' });
    await tokenStore.set(second);
    await repo.logout(true);
    expect(server.sessions.rotate(second.refreshToken)).toBeNull();
  });
});

describe('server giả: đăng nhập Google (POST /auth/social-login, UC-01 3.0)', () => {
  function google(googleCase: MockGoogleCase, deletionScheduledAt?: string) {
    const server = createFakeServer({ now: () => NOW });
    let newAccounts = 0;
    registerAuthHandlers(server, {
      deletionScheduledAt: deletionScheduledAt ? async () => deletionScheduledAt : undefined,
      onNewGoogleAccount: async () => {
        newAccounts += 1;
      },
    });
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    const repo = createApiAuthRepository(client);
    const auth = createAuthUseCases(repo, tokenStore, createMockGoogleIdentity(() => googleCase));
    return { auth, repo, tokenStore, client, newAccounts: () => newAccounts };
  }

  it('người mới: tạo tài khoản (về đầu onboarding), lưu phiên, /me trả tài khoản; người cũ: không tạo tài khoản', async () => {
    const fresh = google('newUser');
    expect(await fresh.auth.loginWithGoogle()).toEqual(AUTH_FIXTURE.me);
    expect(fresh.newAccounts()).toBe(1);
    expect(await fresh.tokenStore.get()).not.toBeNull();

    const old = google('existing');
    expect(await old.auth.loginWithGoogle()).toEqual(AUTH_FIXTURE.me);
    expect(old.newAccounts()).toBe(0);
  });

  it('đình chỉ, chờ xóa (kể cả người cũ đã yêu cầu xóa), token sai: lỗi như backend, không lưu phiên', async () => {
    const suspended = google('suspended');
    await expect(suspended.auth.loginWithGoogle()).rejects.toMatchObject({ status: 403, code: 'ACCOUNT_SUSPENDED', details: { suspendedUntil: expect.any(String) } });
    expect(await suspended.tokenStore.get()).toBeNull();
    await expect(google('pendingDeletion').auth.loginWithGoogle()).rejects.toMatchObject({ status: 403, code: 'ACCOUNT_PENDING_DELETION' });
    await expect(google('existing', '2026-12-30T00:00:00Z').auth.loginWithGoogle()).rejects.toMatchObject({
      code: 'ACCOUNT_PENDING_DELETION',
      details: { deletionScheduledAt: '2026-12-30T00:00:00Z' },
    });
    await expect(google('invalidToken').auth.loginWithGoogle()).rejects.toMatchObject({ status: 401, code: 'INVALID_SOCIAL_TOKEN' });
  });

  it('ca dừng ở phía Google: hủy → null; Play Services, mạng, cấu hình → GoogleSignInError', async () => {
    expect(await google('cancelled').auth.loginWithGoogle()).toBeNull();
    for (const kind of ['playServices', 'network', 'config'] as const) {
      await expect(google(kind).auth.loginWithGoogle()).rejects.toMatchObject({ name: 'GoogleSignInError', kind });
    }
  });

  it('body sai như Bean Validation: thiếu provider hoặc idToken, quá dài → 422; provider lạ → 400', async () => {
    const { client } = google('existing');
    const post = (body: Record<string, unknown>) =>
      client.POST('/auth/social-login', { body: body as { provider: 'google'; idToken: string } }).then((r) => ({ status: r.response.status, error: r.error }));
    expect(await post({ idToken: 'x' })).toMatchObject({ status: 422, error: { error: { code: 'VALIDATION_FAILED', details: [{ field: 'provider' }] } } });
    expect(await post({ provider: 'google', idToken: ' ' })).toMatchObject({ status: 422, error: { error: { details: [{ field: 'idToken' }] } } });
    expect(await post({ provider: 'google', idToken: 'x'.repeat(4097) })).toMatchObject({ status: 422 });
    expect(await post({ provider: 'google', idToken: 'x', nonce: 'n'.repeat(256) })).toMatchObject({ status: 422, error: { error: { details: [{ field: 'nonce' }] } } });
    expect(await post({ provider: 'facebook', idToken: 'x' })).toMatchObject({ status: 400, error: { error: { code: 'MALFORMED_REQUEST' } } });
  });
});

describe('server giả: giới hạn gửi lại mã khôi phục (như InMemoryRecoveryThrottleAdapter)', () => {
  function clocked() {
    let now = NOW;
    const server = createFakeServer({ now: () => now });
    registerAuthHandlers(server);
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore: createMemoryTokenStore(), onSessionExpired: () => undefined, fetchFn: server.fetch });
    return { repo: createApiAuthRepository(client), advance: (ms: number) => { now += ms; } };
  }
  const tooSoon = (retryAfterSeconds: number) => ({
    status: 429,
    code: 'OTP_RESEND_TOO_SOON',
    details: { retryAfterSeconds },
    retryAfterSec: retryAfterSeconds,
  });

  it('gửi lại trong 60 giây → 429 kèm details.retryAfterSeconds và Retry-After; đủ 60 giây → 202', async () => {
    const { repo, advance } = clocked();
    await expect(repo.requestPasswordReset('learner1@pela.local')).resolves.toBeUndefined();
    advance(15_000);
    await expect(repo.requestPasswordReset(' Learner1@Pela.local ')).rejects.toMatchObject(tooSoon(46));
    advance(45_000);
    await expect(repo.requestPasswordReset('learner1@pela.local')).resolves.toBeUndefined();
  });

  it('email không có tài khoản cũng bị giới hạn (không lộ tài khoản)', async () => {
    const { repo } = clocked();
    await expect(repo.requestPasswordReset('nobody@example.com')).resolves.toBeUndefined();
    await expect(repo.requestPasswordReset('nobody@example.com')).rejects.toMatchObject(tooSoon(61));
  });

  it('quá 5 lần trong 1 giờ trượt → chờ tới khi lần đầu ra khỏi cửa sổ', async () => {
    const { repo, advance } = clocked();
    for (let i = 0; i < 5; i += 1) {
      await expect(repo.requestPasswordReset('learner1@pela.local')).resolves.toBeUndefined();
      advance(60_000);
    }
    // Lần đầu ở NOW, đang ở NOW + 5 phút: còn 55 phút.
    await expect(repo.requestPasswordReset('learner1@pela.local')).rejects.toMatchObject(tooSoon(55 * 60 + 1));
    advance(55 * 60_000);
    await expect(repo.requestPasswordReset('learner1@pela.local')).resolves.toBeUndefined();
  });

  it('503 không tốn lượt', async () => {
    const { repo } = clocked();
    await expect(repo.requestPasswordReset('busy@example.com')).rejects.toMatchObject({ status: 503 });
    await expect(repo.requestPasswordReset('busy@example.com')).rejects.toMatchObject({ status: 503 });
  });
});
