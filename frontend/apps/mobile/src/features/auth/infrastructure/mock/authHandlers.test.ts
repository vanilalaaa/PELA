import { describe, expect, it } from 'vitest';
import learnersAdmin from '@pela/fixtures/mock/learners-admin.json';
import { createFakeServer } from '../../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../../core/infrastructure/http/tokenStore';
import { createMemoryKeyValueStore } from '../../../../core/infrastructure/storage/keyValueStore';
import { createApiAuthRepository } from '../ApiAuthRepository';
import { AUTH_FIXTURE, registerAuthHandlers } from './authHandlers';

const NOW = Date.parse('2026-12-10T08:00:00Z');

function setup(legacyAccountStore = createMemoryKeyValueStore()) {
  const server = createFakeServer({ now: () => NOW });
  registerAuthHandlers(server, { legacyAccountStore });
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
    registerAuthHandlers(server, { legacyAccountStore: createMemoryKeyValueStore(), username: async () => 'ten_moi' });
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
    const repo = createApiAuthRepository(client);
    await tokenStore.set(await repo.login({ email: 'a@b.c', password: 'Abcdef12' }));
    expect((await repo.getMe()).username).toBe('ten_moi');
  });

  it('/me lấy họ tên đã sửa ở Hồ sơ nếu có (một nguồn tên cho /me, Hồ sơ, Xếp hạng)', async () => {
    const server = createFakeServer({ now: () => NOW });
    registerAuthHandlers(server, { legacyAccountStore: createMemoryKeyValueStore(), fullName: async () => 'Tên Đã Sửa' });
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

  it('email đã xóa tài khoản (mock tài khoản kiểu cũ) → 403 ACCOUNT_PENDING_DELETION', async () => {
    const store = createMemoryKeyValueStore({
      'mock.account': JSON.stringify({ deleted: [{ email: 'learner1@pela.local', deletionDate: '2027-01-09T00:00:00Z' }] }),
    });
    await expect(setup(store).repo.login({ email: 'learner1@pela.local', password: 'Abcdef12' })).rejects.toMatchObject({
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

  it('quên mật khẩu: 429 kèm Retry-After, mã sai/hết hạn, hạn ngắn, token hỏng, trùng mật khẩu', async () => {
    const { repo } = setup();
    await expect(repo.requestPasswordReset('busy@example.com')).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS', retryAfterSec: 30 });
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
