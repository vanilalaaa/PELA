import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDevMockSettings } from '../../../core/infrastructure/mock';
import { createMemoryKeyValueStore } from '../../../core/infrastructure/storage/keyValueStore';
import { createMockAccountRepository, readMockAccount } from './MockAccountRepository';

beforeEach(() => {
  vi.useFakeTimers();
  useDevMockSettings.getState().setMode('normal');
});
afterEach(() => vi.useRealTimers());

async function run<T>(p: Promise<T>): Promise<T> {
  const settled = p.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.runAllTimersAsync();
  const r = await settled;
  if (!r.ok) throw r.error;
  return r.value;
}

describe('MockAccountRepository (API-25)', () => {
  it('mật khẩu sai → 422; đúng sau đó đặt lại bộ đếm', async () => {
    const r = createMockAccountRepository(createMemoryKeyValueStore());
    await expect(run(r.verifyPassword('WrongPass1'))).rejects.toMatchObject({ status: 422, code: 'INVALID_CURRENT_PASSWORD' });
    await expect(run(r.verifyPassword('Abcdef12'))).resolves.toBeUndefined();
  });

  it('sai 3 lần liên tiếp → 429 kèm Retry-After; hết khóa thì dùng lại được', async () => {
    const r = createMockAccountRepository(createMemoryKeyValueStore());
    for (let i = 0; i < 3; i++) await expect(run(r.verifyPassword('WrongPass1'))).rejects.toMatchObject({ status: 422 });
    await expect(run(r.verifyPassword('Abcdef12'))).rejects.toMatchObject({ status: 429, retryAfterSec: expect.any(Number) });
    vi.setSystemTime(Date.now() + 31_000);
    await expect(run(r.verifyPassword('Abcdef12'))).resolves.toBeUndefined();
  });

  it('đổi mật khẩu: trùng mật khẩu cũ → SAME_PASSWORD', async () => {
    const r = createMockAccountRepository(createMemoryKeyValueStore());
    await expect(run(r.changePassword({ currentPassword: 'Abcdef12', newPassword: 'Abcdef12' }))).rejects.toMatchObject({ code: 'SAME_PASSWORD' });
    await expect(run(r.changePassword({ currentPassword: 'Abcdef12', newPassword: 'Newpass123' }))).resolves.toEqual({ accessToken: 'mock-access-token-2', refreshToken: 'mock-refresh-token-2' });
  });

  it('đổi mật khẩu: trả token do newTokens cấp (bản dev: phiên của server giả)', async () => {
    const r = createMockAccountRepository(createMemoryKeyValueStore(), () => null, () => ({ accessToken: 'fake-access.9', refreshToken: 'fake-refresh.9' }));
    await expect(run(r.changePassword({ currentPassword: 'Abcdef12', newPassword: 'Newpass123' }))).resolves.toEqual({ accessToken: 'fake-access.9', refreshToken: 'fake-refresh.9' });
  });

  it('đổi email: đã dùng → 409; hợp lệ → chờ xác minh, có thể hủy', async () => {
    const r = createMockAccountRepository(createMemoryKeyValueStore());
    await expect(run(r.requestEmailChange('taken@example.com'))).rejects.toMatchObject({ status: 409, code: 'EMAIL_TAKEN' });
    expect(await run(r.requestEmailChange(' New@Example.com '))).toEqual({ pendingEmail: 'new@example.com', resendAfter: 30 });
    expect(await run(r.getEmailChange())).toMatchObject({ pendingEmail: 'new@example.com' });
    await run(r.cancelEmailChange());
    expect(await run(r.getEmailChange())).toBeNull();
  });

  it('xóa tài khoản: sai mật khẩu → 422; đúng → ngày xóa sau 30 ngày và đánh dấu email', async () => {
    const store = createMemoryKeyValueStore();
    const r = createMockAccountRepository(store, () => 'Learner@Example.com');
    await expect(run(r.deleteAccount({ kind: 'password', password: 'WrongPass1' }))).rejects.toMatchObject({ status: 422 });
    const { deletionDate } = await run(r.deleteAccount({ kind: 'password', password: 'Abcdef12' }));
    expect(Date.parse(deletionDate) - Date.now()).toBeGreaterThan(29 * 86_400_000);
    expect((await readMockAccount(store)).deleted.map((d) => d.email)).toEqual(['learner@example.com']);
    expect(await run(r.getDeletionRetentionDays())).toBe(30);
  });

  it('xóa tài khoản Google (chưa có mật khẩu): phải gõ XÓA', async () => {
    const r = createMockAccountRepository(createMemoryKeyValueStore(), () => 'g@example.com');
    await expect(run(r.deleteAccount({ kind: 'text', text: 'xin chào' }))).rejects.toMatchObject({ status: 422, code: 'INVALID_CONFIRMATION' });
    await expect(run(r.deleteAccount({ kind: 'text', text: 'XÓA' }))).resolves.toHaveProperty('deletionDate');
  });
});
