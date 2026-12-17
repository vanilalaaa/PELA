import credentialsFixture from '@pela/fixtures/mock/credentials.json';
import { fixture, mockCall } from '../../../core/infrastructure/mock';
import { ApiRequestError } from '../../../core/infrastructure/http/ApiRequestError';
import { createMemoryKeyValueStore, type KeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import { isDeleteWord } from '../application/accountRules';
import type { AccountRepository, PendingEmailChange } from '../application/AccountRepository';

const data = fixture<{ wrongPassword: string; samePassword: string }>(credentialsFixture);
const KEY = 'mock.account';
const RETENTION_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
/** Số lần nhập sai liên tiếp trước khi bị khóa tạm (để thử 429). */
const MAX_WRONG = 3;
const LOCK_SECONDS = 30;
const RESEND_AFTER = 30;
const TAKEN_EMAIL = 'taken@example.com';
/** Token mới sau khi đổi mật khẩu (mock). */
const NEW_TOKENS = { accessToken: 'mock-access-token-2', refreshToken: 'mock-refresh-token-2' };

interface MockAccountState {
  wrongAttempts: number;
  lockedUntil: number | null;
  pendingEmail: string | null;
  /** Email đã xóa tài khoản: đăng nhập lại bị chặn (Auth.Login.PendingDeletion). */
  deleted: { email: string; deletionDate: string }[];
}
const INITIAL: MockAccountState = { wrongAttempts: 0, lockedUntil: null, pendingEmail: null, deleted: [] };

export async function readMockAccount(store: KeyValueStore): Promise<MockAccountState> {
  try {
    const raw = await store.get(KEY);
    return raw ? { ...INITIAL, ...(JSON.parse(raw) as MockAccountState) } : { ...INITIAL, deleted: [] };
  } catch {
    return { ...INITIAL, deleted: [] };
  }
}
export const resetMockAccount = (store: KeyValueStore) => store.remove(KEY);

/**
 * Mock UC-04 tài khoản (API-25). Mật khẩu sai khi bằng `wrongPassword` của credentials.json (cùng quy ước với đăng
 * nhập); sai 3 lần liên tiếp → 429 khóa 30 giây. Mật khẩu mới = mật khẩu cũ hoặc `samePassword` → SAME_PASSWORD.
 * Email mới `taken@example.com` → 409. Xóa tài khoản đánh dấu email để đăng nhập lại bị chặn.
 */
/** `newTokens`: cặp token trả sau khi đổi mật khẩu; bản dev lấy phiên thật của server giả (auth đã chạy trên đó). */
export function createMockAccountRepository(
  store: KeyValueStore = createMemoryKeyValueStore(),
  getEmail: () => string | null = () => null,
  newTokens: () => { accessToken: string; refreshToken: string } = () => NEW_TOKENS,
): AccountRepository {
  const act = async <T,>(run: (s: MockAccountState) => T | Promise<T>): Promise<T> => {
    const s = await readMockAccount(store);
    await mockCall(() => null, null);
    try {
      return await run(s);
    } finally {
      await store.set(KEY, JSON.stringify(s));
    }
  };
  const checkPassword = (s: MockAccountState, password: string) => {
    const now = Date.now();
    if (s.lockedUntil && s.lockedUntil > now) {
      throw new ApiRequestError(429, 'TOO_MANY_REQUESTS', 'Too many attempts', undefined, Math.ceil((s.lockedUntil - now) / 1000));
    }
    if (password === data.wrongPassword) {
      s.wrongAttempts += 1;
      if (s.wrongAttempts >= MAX_WRONG) {
        s.wrongAttempts = 0;
        s.lockedUntil = now + LOCK_SECONDS * 1000;
      }
      throw new ApiRequestError(422, 'INVALID_CURRENT_PASSWORD', 'Invalid current password');
    }
    s.wrongAttempts = 0;
    s.lockedUntil = null;
  };
  const pending = (email: string): PendingEmailChange => ({ pendingEmail: email, resendAfter: RESEND_AFTER });

  return {
    verifyPassword: (current) => act((s) => checkPassword(s, current)),
    changePassword: ({ currentPassword, newPassword }) =>
      act((s) => {
        checkPassword(s, currentPassword);
        if (newPassword === currentPassword || newPassword === data.samePassword) {
          throw new ApiRequestError(422, 'SAME_PASSWORD', 'New password must differ');
        }
        return newTokens();
      }),
    getEmailChange: async () => {
      const s = await readMockAccount(store);
      return mockCall(() => (s.pendingEmail ? pending(s.pendingEmail) : null), null);
    },
    requestEmailChange: (newEmail) =>
      act((s) => {
        const email = newEmail.trim().toLowerCase();
        if (email === TAKEN_EMAIL) throw new ApiRequestError(409, 'EMAIL_TAKEN', 'Email already in use');
        s.pendingEmail = email;
        return pending(email);
      }),
    resendEmailChange: () =>
      act((s) => {
        if (!s.pendingEmail) throw new ApiRequestError(404, 'NOT_FOUND', 'No pending email change');
        return pending(s.pendingEmail);
      }),
    cancelEmailChange: () =>
      act((s) => {
        s.pendingEmail = null;
      }),
    getDeletionRetentionDays: () => mockCall(() => RETENTION_DAYS, RETENTION_DAYS),
    deleteAccount: (confirmation) =>
      act((s) => {
        if (confirmation.kind === 'password') checkPassword(s, confirmation.password);
        else if (!isDeleteWord(confirmation.text)) throw new ApiRequestError(422, 'INVALID_CONFIRMATION', 'Confirmation text does not match');
        const deletionDate = new Date(Date.now() + RETENTION_DAYS * DAY).toISOString();
        const email = getEmail();
        if (email) s.deleted.push({ email: email.toLowerCase(), deletionDate });
        return { deletionDate };
      }),
  };
}
