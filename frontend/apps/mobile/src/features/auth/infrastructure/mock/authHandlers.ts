import type { Schemas } from '@pela/api-contract';
import authFixture from '@pela/fixtures/mock/auth.json';
import credentials from '@pela/fixtures/mock/credentials.json';
import { fail, noContent, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import type { CefrLevel } from '../../../../domain/types';
import { MOCK_GOOGLE_TOKEN_PREFIX } from './mockGoogleIdentity';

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

const RESET_TOKEN = 'fake-reset-token';

export interface AuthHandlerDeps {
  /** Thời điểm xóa vĩnh viễn nếu tài khoản mẫu đã yêu cầu xóa (BR-33) → 403 ACCOUNT_PENDING_DELETION khi đăng nhập lại. */
  deletionScheduledAt?: () => Promise<string | null>;
  /** Họ tên người học đã sửa ở Hồ sơ; null = giữ tên mẫu. Nguồn chung của `/me`, Hồ sơ và Xếp hạng. */
  fullName?: () => Promise<string | null>;
  username?: () => Promise<string | null>;
  /** Trạng thái onboarding và cấp hiện tại của server giả (một nguồn cho `/me`, khảo sát, Placement, đổi cấp). */
  learnerState?: () => { onboardingStatus: 'surveyPending' | 'placementPending' | 'done'; orientedLevel: CefrLevel | null; cefrLevel: CefrLevel | null };
  /** Đăng nhập Google lần đầu (tạo tài khoản mới, CO-6): server giả về đầu onboarding và đánh dấu tài khoản Google. */
  onNewGoogleAccount?: () => Promise<void>;
}

/** ID token Google giả → email mẫu trong `errorAccounts` để dùng lại đúng lỗi của đăng nhập email (UC-01 2.0.E4, BR-33). */
const GOOGLE_BLOCKED: Record<string, string> = { suspended: 'suspended@example.com', pendingDeletion: 'deleting@example.com' };

/** Lỗi Bean Validation của body như backend (`SocialLoginRequest`): 422 `VALIDATION_FAILED` kèm danh sách ô. */
function socialLoginViolations(body: { provider?: unknown; idToken?: unknown; nonce?: unknown }): { field: string; message: string }[] {
  const out: { field: string; message: string }[] = [];
  if (body.provider == null) out.push({ field: 'provider', message: 'must not be null' });
  if (typeof body.idToken !== 'string' || body.idToken.trim() === '') out.push({ field: 'idToken', message: 'must not be blank' });
  else if (body.idToken.length > 4096) out.push({ field: 'idToken', message: 'size must be between 0 and 4096' });
  if (typeof body.nonce === 'string' && body.nonce.length > 255) out.push({ field: 'nonce', message: 'size must be between 0 and 255' });
  return out;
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
    const at = email === data.me.email ? await deps.deletionScheduledAt?.() : null;
    return at ? fail(403, 'ACCOUNT_PENDING_DELETION', { details: { deletionScheduledAt: at } }) : null;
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

  // UC-01 3.0 (API-3): đổi ID token Google lấy phiên. Token giả `mock-google.<ca>` (mockGoogleIdentity); token khác → 401.
  server.on(
    'POST /auth/social-login',
    async (req) => {
      const body = (req.body ?? {}) as { provider?: unknown; idToken?: unknown; nonce?: unknown };
      // Giá trị lạ của enum `provider` không đọc được thành JSON hợp lệ ở backend (HttpMessageNotReadable).
      if (body.provider != null && body.provider !== 'google') return fail(400, 'MALFORMED_REQUEST', { message: 'Request body is missing or malformed' });
      const violations = socialLoginViolations(body);
      if (violations.length > 0) return fail(422, 'VALIDATION_FAILED', { details: violations });
      const token = String(body.idToken);
      const kind = token.startsWith(MOCK_GOOGLE_TOKEN_PREFIX) ? token.slice(MOCK_GOOGLE_TOKEN_PREFIX.length) : '';
      if (kind === 'newUser') {
        await deps.onNewGoogleAccount?.();
        return reply<Schemas['TokenResponse']>(200, server.sessions.issue(data.me.userId));
      }
      if (kind === 'existing') {
        return (await deletedAccount(data.me.email)) ?? reply<Schemas['TokenResponse']>(200, server.sessions.issue(data.me.userId));
      }
      const blocked = GOOGLE_BLOCKED[kind];
      if (blocked) return errorFor(blocked, 'login')!;
      return fail(401, 'INVALID_SOCIAL_TOKEN', { message: 'Social sign-in token is invalid or expired' });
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
      ...deps.learnerState?.(),
    }));
}
