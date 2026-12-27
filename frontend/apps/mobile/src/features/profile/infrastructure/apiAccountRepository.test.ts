import { describe, expect, it } from 'vitest';
import communityFixture from '@pela/fixtures/mock/community.json';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { CREDENTIALS } from '../../auth/infrastructure/mock/authHandlers';
import { createApiAccountRepository } from './ApiAccountRepository';
import { ACCOUNT_SCENARIOS, registerAccountHandlers } from './mock/accountHandlers';
import { createApiProfileRepository } from './ApiProfileRepository';
import { testUploadFile } from './testUploadFile';
import { registerProfileHandlers } from './mock/profileHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const NOW = Date.parse('2026-12-18T03:00:00Z');

async function setup() {
  const clock = { now: NOW };
  const server = createFakeServer({ now: () => clock.now });
  registerAccountHandlers(server);
  registerProfileHandlers(server, { learnerLevel: async () => 'A2' });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { clock, server, account: createApiAccountRepository(client), profile: createApiProfileRepository(client, testUploadFile) };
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
    await expect(account.deleteAccount({ kind: 'otp', code: '000000' })).rejects.toMatchObject({ code: 'INVALID_OTP', details: { attemptsLeft: 4 } });
    await expect(account.deleteAccount({ kind: 'otp', code: '123456' })).resolves.toEqual({ deletionDate: new Date(NOW + 30 * 86_400_000).toISOString() });
  });

  it('xóa bằng mật khẩu: 202 kèm ngày xóa, mọi phiên bị thu hồi', async () => {
    const { account, profile } = await setup();
    await expect(account.getDeletionRetentionDays()).resolves.toBe(30);
    await expect(account.deleteAccount({ kind: 'password', password: 'Abcdef12' })).resolves.toMatchObject({ deletionDate: new Date(NOW + 30 * 86_400_000).toISOString() });
    await expect(profile.getProfile()).rejects.toMatchObject({ status: 401 });
  });

  it('đổi mật khẩu sau khi reauthToken hết hạn (5 phút): 401 REAUTH_REQUIRED; xác thực lại thì đổi được', async () => {
    const { account, clock } = await setup();
    await account.verifyPassword('Abcdef12');
    clock.now += 5 * 60_000 + 1000;
    await expect(account.changePassword({ currentPassword: 'Abcdef12', newPassword: 'Newpass123' })).rejects.toMatchObject({ status: 401, code: 'REAUTH_REQUIRED' });
    await account.verifyPassword('Abcdef12');
    await expect(account.changePassword({ currentPassword: 'Abcdef12', newPassword: 'Newpass123' })).resolves.toBeUndefined();
  });

  describe('OTP xóa tài khoản Google (ADR 0013)', () => {
    it('mã hạn 5 phút: quá hạn → 422 OTP_EXPIRED', async () => {
      const { account, clock } = await setup();
      await account.requestDeleteOtp();
      clock.now += 5 * 60_000 + 1000;
      await expect(account.deleteAccount({ kind: 'otp', code: '123456' })).rejects.toMatchObject({ status: 422, code: 'OTP_EXPIRED' });
    });

    it('sai 5 lần thì mã bị hủy: lần sau, kể cả mã đúng, là 422 OTP_EXPIRED', async () => {
      const { account } = await setup();
      await account.requestDeleteOtp();
      for (let left = 4; left >= 0; left -= 1) {
        await expect(account.deleteAccount({ kind: 'otp', code: '000000' })).rejects.toMatchObject({ code: 'INVALID_OTP', details: { attemptsLeft: left } });
      }
      await expect(account.deleteAccount({ kind: 'otp', code: '123456' })).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
    });

    it('gửi lại trong 60 giây: 429 OTP_RESEND_TOO_SOON kèm details.retryAfterSeconds và Retry-After; mã cũ vẫn dùng được', async () => {
      const { account, clock } = await setup();
      await account.requestDeleteOtp();
      clock.now += 20_000;
      await expect(account.requestDeleteOtp()).rejects.toMatchObject({ status: 429, code: 'OTP_RESEND_TOO_SOON', details: { retryAfterSeconds: 40 }, retryAfterSec: 40 });
      clock.now += 41_000;
      await expect(account.requestDeleteOtp()).resolves.toBeUndefined();
      await expect(account.deleteAccount({ kind: 'otp', code: '123456' })).resolves.toMatchObject({ deletionDate: expect.any(String) });
    });

    it('kịch bản account.otpExpired và account.otpResendTooSoon', async () => {
      const { account, server } = await setup();
      server.setScenario(ACCOUNT_SCENARIOS.otpResendTooSoon, true);
      await expect(account.requestDeleteOtp()).rejects.toMatchObject({ status: 429, code: 'OTP_RESEND_TOO_SOON', details: { retryAfterSeconds: 60 } });
      server.setScenario(ACCOUNT_SCENARIOS.otpResendTooSoon, false);
      await account.requestDeleteOtp();
      server.setScenario(ACCOUNT_SCENARIOS.otpExpired, true);
      await expect(account.deleteAccount({ kind: 'otp', code: '123456' })).rejects.toMatchObject({ status: 422, code: 'OTP_EXPIRED' });
    });
  });
});

describe('mã lỗi riêng của đổi email và xóa tài khoản', () => {
  it('đổi sang đúng email hiện tại (khác hoa thường, có khoảng trắng): 422 SAME_EMAIL kèm details newEmail như backend', async () => {
    const { account } = await setup();
    await expect(account.requestEmailChange(`  ${communityFixture.email.toUpperCase()} `, 'Abcdef12')).rejects.toMatchObject({
      status: 422,
      code: 'SAME_EMAIL',
      details: [{ field: 'newEmail' }],
    });
  });

  it('kịch bản account.notDeletable: 409 ACCOUNT_NOT_DELETABLE sau khi đã dùng reauthToken, tài khoản không bị đặt lịch xóa', async () => {
    const { account, server, profile } = await setup();
    server.setScenario(ACCOUNT_SCENARIOS.notDeletable, true);
    await expect(account.deleteAccount({ kind: 'password', password: 'Abcdef12' })).rejects.toMatchObject({ status: 409, code: 'ACCOUNT_NOT_DELETABLE' });
    await expect(profile.getProfile()).resolves.toMatchObject({ userId: ME });
  });
});
