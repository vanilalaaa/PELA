import { describe, expect, it, vi } from 'vitest';
import type { AccountRepository } from './AccountRepository';
import { createAccountUseCases } from './accountUseCases';

const repo = (over: Partial<AccountRepository> = {}): AccountRepository => ({
  verifyPassword: vi.fn(),
  changePassword: vi.fn(async () => ({ accessToken: 'a2', refreshToken: 'r2' })),
  getEmailChange: vi.fn(),
  requestEmailChange: vi.fn(),
  resendEmailChange: vi.fn(),
  cancelEmailChange: vi.fn(),
  getDeletionRetentionDays: vi.fn(),
  deleteAccount: vi.fn(async () => ({ deletionDate: '2027-01-01T00:00:00Z' })),
  ...over,
});

describe('createAccountUseCases', () => {
  it('đổi mật khẩu thành công: lưu token mới của thiết bị hiện tại', async () => {
    const onTokens = vi.fn(async () => undefined);
    const uc = createAccountUseCases(repo(), { onTokens, onDeleted: vi.fn(async () => undefined) });
    await uc.changePassword({ currentPassword: 'a', newPassword: 'b' });
    expect(onTokens).toHaveBeenCalledWith({ accessToken: 'a2', refreshToken: 'r2' });
  });

  it('đổi mật khẩu lỗi: không lưu token', async () => {
    const onTokens = vi.fn(async () => undefined);
    const uc = createAccountUseCases(repo({ changePassword: vi.fn(async () => Promise.reject(new Error('422'))) }), { onTokens, onDeleted: vi.fn(async () => undefined) });
    await expect(uc.changePassword({ currentPassword: 'a', newPassword: 'b' })).rejects.toThrow();
    expect(onTokens).not.toHaveBeenCalled();
  });

  it('xóa tài khoản: dọn dữ liệu cục bộ sau khi server xác nhận; dọn lỗi không làm hỏng kết quả', async () => {
    const onDeleted = vi.fn(async () => Promise.reject(new Error('disk')));
    const uc = createAccountUseCases(repo(), { onTokens: vi.fn(async () => undefined), onDeleted });
    await expect(uc.deleteAccount({ kind: 'text', text: 'XÓA' })).resolves.toEqual({ deletionDate: '2027-01-01T00:00:00Z' });
    expect(onDeleted).toHaveBeenCalledOnce();
  });

  it('xóa tài khoản bị server từ chối: không dọn dữ liệu cục bộ', async () => {
    const onDeleted = vi.fn(async () => undefined);
    const uc = createAccountUseCases(repo({ deleteAccount: vi.fn(async () => Promise.reject(new Error('422'))) }), { onTokens: vi.fn(async () => undefined), onDeleted });
    await expect(uc.deleteAccount({ kind: 'password', password: 'x' })).rejects.toThrow();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
