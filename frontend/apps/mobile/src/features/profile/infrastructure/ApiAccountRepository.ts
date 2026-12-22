import type { PelaClient, Schemas } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { AccountRepository } from '../application/AccountRepository';

type Purpose = Schemas['ReauthPurpose'];

/** Mặc định SRS khi openapi chưa trả (API-68): BR-33 giữ dữ liệu 30 ngày; chờ gửi lại email xác minh do server quy định (API-67). */
const DEFAULT_RETENTION_DAYS = 30;
const DEFAULT_RESEND_AFTER_SEC = 60;

/**
 * Tài khoản qua openapi: `POST /me/reauth` (mật khẩu hoặc OTP) → `reauthToken` dùng một lần gắn `purpose`, rồi
 * `/account/change-password`, `/account/change-email`, `DELETE /account`.
 */
export function createApiAccountRepository(client: PelaClient): AccountRepository {
  /** Token của bước 1 đổi mật khẩu, giữ trong bộ nhớ tới khi dùng (dùng một lần). */
  let passwordToken: string | null = null;

  const reauthWithPassword = (purpose: Purpose, password: string) =>
    call(async () => unwrap(await client.POST('/me/reauth', { body: { purpose, password } })).reauthToken);

  return {
    verifyPassword: async (currentPassword) => {
      passwordToken = await reauthWithPassword('change_password', currentPassword);
    },
    changePassword: async ({ currentPassword, newPassword }) => {
      const reauthToken = passwordToken ?? (await reauthWithPassword('change_password', currentPassword));
      passwordToken = null;
      await call(async () =>
        unwrap(await client.POST('/account/change-password', { body: { reauthToken, newPassword, confirmPassword: newPassword } })),
      );
    },
    manageEmailChange: false,
    getEmailChange: async () => null,
    requestEmailChange: async (newEmail, password) => {
      const reauthToken = await reauthWithPassword('change_email', password);
      await call(async () => unwrap(await client.POST('/account/change-email', { body: { newEmail, reauthToken } })));
      return { pendingEmail: newEmail, resendAfter: DEFAULT_RESEND_AFTER_SEC };
    },
    resendEmailChange: async () => {
      throw new Error('Gửi lại email xác minh chưa có endpoint (API-67)');
    },
    cancelEmailChange: async () => {
      throw new Error('Hủy đổi email chưa có endpoint (API-67)');
    },
    getDeletionRetentionDays: async () => DEFAULT_RETENTION_DAYS,
    requestDeleteOtp: () => call(async () => void unwrap(await client.POST('/me/reauth/otp', { body: { purpose: 'delete_account' } }))),
    deleteAccount: async (confirmation) => {
      const reauthToken =
        confirmation.kind === 'password'
          ? await reauthWithPassword('delete_account', confirmation.password)
          : await call(async () => unwrap(await client.POST('/me/reauth', { body: { purpose: 'delete_account', otp: confirmation.code } })).reauthToken);
      const r = await call(async () => unwrap(await client.DELETE('/account', { body: { reauthToken } })));
      return { deletionDate: r.deletionScheduledAt };
    },
  };
}
