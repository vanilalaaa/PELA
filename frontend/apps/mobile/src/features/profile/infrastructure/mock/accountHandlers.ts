import authFixture from '@pela/fixtures/mock/auth.json';
import type { Schemas } from '@pela/api-contract';
import { fail, noContent, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { COMMUNITY_SETTINGS, SELF_USER_ID, communityModel } from '../../../../core/infrastructure/fakeServer/communityModel';
import { CREDENTIALS } from '../../../auth/infrastructure/mock/authHandlers';

/**
 * Xác thực lại và thao tác tài khoản của server giả (UC-04): `POST /me/reauth` (mật khẩu hoặc OTP) → `reauthToken` dùng một lần
 * gắn `purpose`, rồi `/account/change-password`, `/account/change-email`, `DELETE /account`. Sai mật khẩu tính chung bộ đếm khóa
 * đăng nhập (SEC-5); OTP sai quá số lần thì hủy.
 */

export const ACCOUNT_SCENARIOS = {
  reauthLocked: 'account.reauthLocked',
  googleOnly: 'account.googleOnly',
  emailTaken: 'email.taken',
  otpExpired: 'account.otpExpired',
  otpResendTooSoon: 'account.otpResendTooSoon',
  notDeletable: 'account.notDeletable',
} as const;
export const ACCOUNT_SCENARIO_DESCRIPTIONS: Record<string, string> = {
  [ACCOUNT_SCENARIOS.reauthLocked]: 'Tài khoản: xác thực lại bị khóa do sai mật khẩu nhiều lần (423)',
  [ACCOUNT_SCENARIOS.googleOnly]: 'Tài khoản: chỉ đăng nhập Google, chưa có mật khẩu (CO-6)',
  [ACCOUNT_SCENARIOS.emailTaken]: 'Tài khoản: email mới đã được dùng (409)',
  [ACCOUNT_SCENARIOS.otpExpired]: 'Tài khoản: mã OTP xác thực lại đã hết hạn hoặc bị hủy (422 OTP_EXPIRED)',
  [ACCOUNT_SCENARIOS.otpResendTooSoon]: 'Tài khoản: gửi lại OTP quá sớm (429 OTP_RESEND_TOO_SOON, mã cũ còn hạn)',
  [ACCOUNT_SCENARIOS.notDeletable]: 'Tài khoản: không còn ở trạng thái xóa được, vd. vừa yêu cầu xóa ở máy khác (409 ACCOUNT_NOT_DELETABLE)',
};

type Purpose = Schemas['ReauthPurpose'];
const PURPOSES: readonly Purpose[] = ['delete_account', 'change_email', 'change_password'];
const MAX_WRONG_PASSWORDS = 3;
/** `reauth.otp_max_attempts`, `reauth.otp_ttl_minutes`, `reauth.otp_resend_seconds` (V23). */
const MAX_OTP_ATTEMPTS = COMMUNITY_SETTINGS.otpMaxAttempts;
const OTP_TTL_MS = COMMUNITY_SETTINGS.otpTtlMinutes * 60_000;
const OTP_RESEND_MS = COMMUNITY_SETTINGS.otpResendSeconds * 1000;
const REAUTH_TTL_MS = COMMUNITY_SETTINGS.reauthTtlMinutes * 60_000;
const LOCK_MS = authFixture.lockMinutes * 60_000;

interface Token {
  purpose: Purpose;
  expiresAt: number;
}

export function registerAccountHandlers(server: FakeServer): void {
  const community = communityModel(server);
  for (const [id, description] of Object.entries(ACCOUNT_SCENARIO_DESCRIPTIONS)) server.defineScenario({ id, description });

  const tokens = new Map<string, Token>();
  let wrongPasswords = 0;
  let lockedUntil = 0;
  let otp: { purpose: Purpose; attemptsLeft: number; expiresAt: number; sentAt: number } | null = null;
  let seq = 0;

  const locked = () => {
    if (server.isScenario(ACCOUNT_SCENARIOS.reauthLocked)) return fail(423, 'ACCOUNT_LOCKED', { details: { lockedUntil: new Date(server.now() + LOCK_MS).toISOString() } });
    if (lockedUntil > server.now()) return fail(423, 'ACCOUNT_LOCKED', { details: { lockedUntil: new Date(lockedUntil).toISOString() } });
    return null;
  };
  const issue = (purpose: Purpose) => {
    const token = `reauth-${++seq}`;
    const expiresAt = server.now() + REAUTH_TTL_MS;
    tokens.set(token, { purpose, expiresAt });
    return reply<{ reauthToken: string; expiresAt: string }>(200, { reauthToken: token, expiresAt: new Date(expiresAt).toISOString() });
  };
  /** Dùng token đúng một lần, đúng mục đích và còn hạn; sai thì 401 REAUTH_REQUIRED. */
  const consume = (token: unknown, purpose: Purpose): boolean => {
    const rec = typeof token === 'string' ? tokens.get(token) : undefined;
    if (typeof token === 'string') tokens.delete(token);
    return !!rec && rec.purpose === purpose && rec.expiresAt > server.now();
  };

  server.on('POST /me/reauth', (req) => {
    const body = (req.body ?? {}) as { purpose?: Purpose; password?: string; otp?: string };
    if (!body.purpose || !PURPOSES.includes(body.purpose) || (body.password === undefined) === (body.otp === undefined)) return fail(422, 'VALIDATION_FAILED');
    const lock = locked();
    if (lock) return lock;
    if (body.otp !== undefined) {
      if (server.isScenario(ACCOUNT_SCENARIOS.otpExpired) || !otp || otp.purpose !== body.purpose || otp.expiresAt <= server.now()) return fail(422, 'OTP_EXPIRED');
      if (body.otp !== COMMUNITY_SETTINGS.otpCode) {
        otp.attemptsLeft -= 1;
        const attemptsLeft = otp.attemptsLeft;
        if (attemptsLeft <= 0) otp = null;
        return fail(422, 'INVALID_OTP', { details: { field: 'otp', attemptsLeft: Math.max(0, attemptsLeft) } });
      }
      otp = null;
      return issue(body.purpose);
    }
    if (!community.hasPassword()) return fail(409, 'PASSWORD_NOT_SET');
    if (body.password === CREDENTIALS.wrongPassword) {
      wrongPasswords += 1;
      if (wrongPasswords >= MAX_WRONG_PASSWORDS) {
        wrongPasswords = 0;
        lockedUntil = server.now() + LOCK_MS;
        return fail(423, 'ACCOUNT_LOCKED', { details: { lockedUntil: new Date(lockedUntil).toISOString() } });
      }
      return fail(422, 'INVALID_CURRENT_PASSWORD', { details: { field: 'password' } });
    }
    wrongPasswords = 0;
    return issue(body.purpose);
  });

  server.on('POST /me/reauth/otp', (req) => {
    const purpose = (req.body as { purpose?: Purpose } | undefined)?.purpose;
    if (!purpose || !PURPOSES.includes(purpose)) return fail(422, 'VALIDATION_FAILED');
    if (purpose !== 'delete_account' && !community.hasPassword()) return fail(409, 'PASSWORD_NOT_SET');
    // Gửi lại sớm hơn `reauth.otp_resend_seconds`: 429, mã cũ vẫn dùng được tới khi hết hạn.
    const waitMs = server.isScenario(ACCOUNT_SCENARIOS.otpResendTooSoon)
      ? OTP_RESEND_MS
      : otp && otp.purpose === purpose && otp.sentAt + OTP_RESEND_MS > server.now()
        ? otp.sentAt + OTP_RESEND_MS - server.now()
        : 0;
    if (waitMs > 0) {
      const retryAfterSeconds = Math.ceil(waitMs / 1000);
      return fail(429, 'OTP_RESEND_TOO_SOON', { details: { retryAfterSeconds }, retryAfterSec: retryAfterSeconds });
    }
    otp = { purpose, attemptsLeft: MAX_OTP_ATTEMPTS, expiresAt: server.now() + OTP_TTL_MS, sentAt: server.now() };
    return reply(202, { expiresAt: new Date(otp.expiresAt).toISOString() });
  });

  server.on('POST /account/change-password', (req) => {
    const body = (req.body ?? {}) as { reauthToken?: string; newPassword?: string; confirmPassword?: string };
    if (!community.hasPassword()) return fail(409, 'PASSWORD_NOT_SET');
    if (!consume(body.reauthToken, 'change_password')) return fail(401, 'REAUTH_REQUIRED');
    if (!body.newPassword || body.newPassword !== body.confirmPassword) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'confirmPassword', code: 'MISMATCH' }] });
    if (body.newPassword === CREDENTIALS.samePassword) return fail(422, 'SAME_PASSWORD');
    return noContent(204);
  });

  server.on('POST /account/change-email', (req) => {
    const body = (req.body ?? {}) as { reauthToken?: string; newEmail?: string };
    if (!community.hasPassword()) return fail(409, 'PASSWORD_NOT_SET');
    if (!consume(body.reauthToken, 'change_email')) return fail(401, 'REAUTH_REQUIRED');
    const email = (body.newEmail ?? '').trim().toLowerCase();
    if (!email) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'newEmail', code: 'REQUIRED' }] });
    if (email === community.email()) {
      return fail(422, 'SAME_EMAIL', { message: 'New email must be different from the current one', details: [{ field: 'newEmail', message: 'must differ from current email' }] });
    }
    // Email của learner khác trong seed (learnerN@pela.local) hoặc kịch bản `email.taken` (BR-1).
    if (server.isScenario(ACCOUNT_SCENARIOS.emailTaken) || /^learner[2-8]@pela\.local$/.test(email)) return fail(409, 'EMAIL_ALREADY_REGISTERED');
    return noContent(202);
  });

  server.on('DELETE /account', (req) => {
    const body = (req.body ?? {}) as { reauthToken?: string };
    if (!consume(body.reauthToken, 'delete_account')) return fail(401, 'REAUTH_REQUIRED');
    // Như `AccountDeletionService`: reauthToken đã dùng rồi mới kiểm trạng thái tài khoản.
    if (server.isScenario(ACCOUNT_SCENARIOS.notDeletable)) return fail(409, 'ACCOUNT_NOT_DELETABLE');
    const at = community.scheduleDeletion();
    community.commit();
    // Đăng xuất mọi thiết bị ngay (BR-33); phản hồi này vẫn tới được máy gọi.
    server.sessions.revokeUser(SELF_USER_ID);
    return reply(202, { deletionScheduledAt: at });
  });
}
