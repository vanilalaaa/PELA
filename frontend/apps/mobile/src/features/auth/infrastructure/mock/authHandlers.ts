import type { Schemas } from '@pela/api-contract';
import authFixture from '@pela/fixtures/mock/auth.json';
import credentials from '@pela/fixtures/mock/credentials.json';
import { fail, noContent, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import type { KeyValueStore } from '../../../../core/infrastructure/storage/keyValueStore';

/**
 * Handler của server giả cho /auth/* và /me (Bảng 6.3; DTO theo openapi). `ApiAuthRepository` chạy nguyên vẹn trên đó.
 * Đăng nhập bằng email bất kỳ (trừ email lỗi mẫu) đều vào learner 1 của seed; xem `_note` trong auth.json.
 */

type Step = 'login' | 'register' | 'forgot' | 'otp';

interface ErrorAccount {
  status: number;
  code: string;
  details?: Record<string, unknown>;
  on?: Exclude<Step, 'login'>;
  retryAfterSec?: number;
}

export interface AuthFixture {
  me: Schemas['Me'];
  otpCode: string;
  resetTokenTtlSec: number;
  lockMinutes: number;
  expiredResetToken: string;
  errorAccounts: Record<string, ErrorAccount>;
  resetCases: Record<string, { expiresIn?: number; resetToken?: string }>;
}

export const AUTH_FIXTURE = authFixture as unknown as AuthFixture;
/** Mật khẩu mẫu dùng chung với mock tài khoản kiểu cũ (credentials.json). */
export const CREDENTIALS: { wrongPassword: string; samePassword: string } = credentials;

/** Khoá trong kho của MockAccountRepository (mock kiểu cũ) ghi email đã xóa tài khoản. */
const LEGACY_ACCOUNT_KEY = 'mock.account';
const RESET_TOKEN = 'fake-reset-token';

export interface AuthHandlerDeps {
  /** Kho của mock tài khoản kiểu cũ: email đã xóa tài khoản → 403 ACCOUNT_PENDING_DELETION khi đăng nhập lại. */
  legacyAccountStore?: KeyValueStore;
  /** Họ tên người học đã sửa ở Hồ sơ; null = giữ tên mẫu. Nguồn chung của `/me`, Hồ sơ và Xếp hạng. */
  fullName?: () => Promise<string | null>;
  username?: () => Promise<string | null>;
}

const emailOf = (body: unknown) => String((body as { email?: unknown } | undefined)?.email ?? '').trim().toLowerCase();

export function registerAuthHandlers(server: FakeServer, deps: AuthHandlerDeps = {}): void {
  const data = AUTH_FIXTURE;

  function errorFor(email: string, step: Step): Response | null {
    const account = data.errorAccounts[email];
    if (!account || (account.on ?? 'login') !== step) return null;
    const details =
      account.code === 'ACCOUNT_LOCKED'
        ? { lockedUntil: new Date(server.now() + data.lockMinutes * 60_000).toISOString() }
        : account.details;
    return fail(account.status, account.code, { details, retryAfterSec: account.retryAfterSec });
  }

  async function deletedAccount(email: string): Promise<Response | null> {
    const raw = await deps.legacyAccountStore?.get(LEGACY_ACCOUNT_KEY);
    if (!raw) return null;
    try {
      const deleted = (JSON.parse(raw) as { deleted?: { email: string; deletionDate: string }[] }).deleted ?? [];
      const hit = deleted.find((d) => d.email === email);
      return hit ? fail(403, 'ACCOUNT_PENDING_DELETION', { details: { deletionScheduledAt: hit.deletionDate } }) : null;
    } catch {
      return null;
    }
  }

  server.on(
    'POST /auth/register',
    (req) => {
      const email = emailOf(req.body);
      return (
        errorFor(email, 'register') ??
        reply<Schemas['RegisterResponse']>(201, { userId: data.me.userId, email, status: 'unverified' })
      );
    },
    { public: true },
  );

  server.on(
    'POST /auth/login',
    async (req) => {
      const email = emailOf(req.body);
      const blocked = (await deletedAccount(email)) ?? errorFor(email, 'login');
      if (blocked) return blocked;
      if ((req.body as { password?: string }).password === CREDENTIALS.wrongPassword) return fail(401, 'INVALID_CREDENTIALS');
      return reply(200, server.sessions.issue(data.me.userId));
    },
    { public: true },
  );

  server.on(
    'POST /auth/refresh',
    (req) => {
      const tokens = server.sessions.rotate(String((req.body as { refreshToken?: unknown }).refreshToken ?? ''));
      return tokens ? reply(200, tokens) : fail(401, 'INVALID_REFRESH_TOKEN');
    },
    { public: true },
  );

  server.on('POST /auth/logout', (req) => {
    if ((req.body as { allDevices?: boolean } | undefined)?.allDevices) server.sessions.revokeUser(req.userId!);
    else {
      const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1];
      if (token) server.sessions.revokeAccess(token);
    }
    return noContent();
  });

  server.on('POST /auth/password/forgot', (req) => errorFor(emailOf(req.body), 'forgot') ?? noContent(202), { public: true });

  server.on(
    'POST /auth/password/verify-otp',
    (req) => {
      const email = emailOf(req.body);
      const error = errorFor(email, 'otp');
      if (error) return error;
      if ((req.body as { code?: string }).code !== data.otpCode) return fail(422, 'INVALID_OTP');
      return reply(200, { resetToken: RESET_TOKEN, expiresIn: data.resetTokenTtlSec, ...data.resetCases[email] });
    },
    { public: true },
  );

  server.on(
    'POST /auth/password/reset',
    (req) => {
      const body = req.body as { resetToken?: string; newPassword?: string };
      if (body.resetToken === data.expiredResetToken) return fail(401, 'INVALID_RESET_TOKEN');
      if (body.newPassword === CREDENTIALS.samePassword) return fail(422, 'SAME_PASSWORD');
      return noContent();
    },
    { public: true },
  );

  server.on('GET /me', async () => reply<Schemas['Me']>(200, {
      ...data.me,
      fullName: (await deps.fullName?.()) ?? data.me.fullName,
      username: (await deps.username?.()) ?? data.me.username,
    }));
}
