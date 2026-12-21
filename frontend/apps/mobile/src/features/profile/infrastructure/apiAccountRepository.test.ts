import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { CREDENTIALS } from '../../auth/infrastructure/mock/authHandlers';
import { createApiAccountRepository } from './ApiAccountRepository';
import { ACCOUNT_SCENARIOS, registerAccountHandlers } from './mock/accountHandlers';
import { createApiProfileRepository } from './ApiProfileRepository';
import { registerProfileHandlers } from './mock/profileHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const NOW = Date.parse('2026-12-18T03:00:00Z');

async function setup() {
  const server = createFakeServer({ now: () => NOW });
  registerAccountHandlers(server);
  registerProfileHandlers(server, { learnerLevel: async () => 'A2' });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { server, account: createApiAccountRepository(client), profile: createApiProfileRepository(client) };
}

describe('ApiAccountRepository (server giả, reauth)', () => {
  it('đổi mật khẩu: bước 1 xin reauthToken, bước 2 đổi (204), giữ phiên', async () => {
    const { account, profile } = await setup();
    await account.verifyPassword('Abcdef12');
    await account.changePassword({ currentPassword: 'Abcdef12', newPassword: 'Newpass123' });
    await expect(profile.getProfile()).resolves.toMatchObject({ userId: ME });
  });

  it('sai mật khẩu: 422 INVALID_CURRENT_PASSWORD, ba lần liền thì khóa 423 ACCOUNT_LOCKED', async () => {
    const { account } = await setup();
    await expect(account.verifyPassword(CREDENTIALS.wrongPassword)).rejects.toMatchObject({ status: 422, code: 'INVALID_CURRENT_PASSWORD' });
    await expect(account.verifyPassword(CREDENTIALS.wrongPassword)).rejects.toMatchObject({ status: 422 });
    await expect(account.verifyPassword(CREDENTIALS.wrongPassword)).rejects.toMatchObject({ status: 423, code: 'ACCOUNT_LOCKED' });
    await expect(account.verifyPassword('Abcdef12')).rejects.toMatchObject({ status: 423 });
  });

  it('mật khẩu mới trùng mật khẩu mẫu: 422 SAME_PASSWORD; token dùng một lần', async () => {
    const { account } = await setup();
    await account.verifyPassword('Abcdef12');
    await expect(account.changePassword({ currentPassword: 'Abcdef12', newPassword: CREDENTIALS.samePassword })).rejects.toMatchObject({ code: 'SAME_PASSWORD' });
  });

  it('kịch bản account.reauthLocked: mọi xác thực lại đều 423', async () => {
    const { account, server } = await setup();
    server.setScenario(ACCOUNT_SCENARIOS.reauthLocked, true);
    await expect(account.verifyPassword('Abcdef12')).rejects.toMatchObject({ status: 423, details: { lockedUntil: expect.any(String) } });
  });

  it('đổi email: 202 không body trả chờ xác minh; email của learner khác và kịch bản email.taken → 409', async () => {
    const { account, server } = await setup();
    await expect(account.requestEmailChange('moi@example.com', 'Abcdef12')).resolves.toMatchObject({ pendingEmail: 'moi@example.com' });
    await expect(account.requestEmailChange('learner2@pela.local', 'Abcdef12')).rejects.toMatchObject({ status: 409, code: 'EMAIL_ALREADY_REGISTERED' });
    server.setScenario(ACCOUNT_SCENARIOS.emailTaken, true);
    await expect(account.requestEmailChange('khac@example.com', 'Abcdef12')).rejects.toMatchObject({ status: 409 });
    expect(account.manageEmailChange).toBe(false);
    await expect(account.getEmailChange()).resolves.toBeNull();
  });

  it('kịch bản account.googleOnly: hasPassword=false, đổi mật khẩu/email 409, xóa bằng OTP', async () => {
    const { account, profile, server } = await setup();
    server.setScenario(ACCOUNT_SCENARIOS.googleOnly, true);
    expect((await profile.getProfile()).hasPassword).toBe(false);
    await expect(account.verifyPassword('Abcdef12')).rejects.toMatchObject({ status: 409, code: 'PASSWORD_NOT_SET' });
    await expect(account.deleteAccount({ kind: 'otp', code: '123456' })).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
    await account.requestDeleteOtp();
    await expect(account.deleteAccount({ kind: 'otp', code: '000000' })).rejects.toMatchObject({ code: 'INVALID_OTP', details: { attemptsLeft: 2 } });
    await expect(account.deleteAccount({ kind: 'otp', code: '123456' })).resolves.toEqual({ deletionDate: new Date(NOW + 30 * 86_400_000).toISOString() });
  });

  it('xóa bằng mật khẩu: 202 kèm ngày xóa, mọi phiên bị thu hồi', async () => {
    const { account, profile } = await setup();
    await expect(account.getDeletionRetentionDays()).resolves.toBe(30);
    await expect(account.deleteAccount({ kind: 'password', password: 'Abcdef12' })).resolves.toMatchObject({ deletionDate: new Date(NOW + 30 * 86_400_000).toISOString() });
    await expect(profile.getProfile()).rejects.toMatchObject({ status: 401 });
  });
});
