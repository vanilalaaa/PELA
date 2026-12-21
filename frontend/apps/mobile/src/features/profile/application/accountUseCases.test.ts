import { describe, expect, it, vi } from 'vitest';
import type { AccountRepository } from './AccountRepository';
import { createAccountUseCases } from './accountUseCases';

const repo = (over: Partial<AccountRepository> = {}): AccountRepository => ({
  verifyPassword: vi.fn(),
  changePassword: vi.fn(),
  manageEmailChange: false,
  requestDeleteOtp: vi.fn(),
  getEmailChange: vi.fn(),
  requestEmailChange: vi.fn(),
  resendEmailChange: vi.fn(),
  cancelEmailChange: vi.fn(),
  getDeletionRetentionDays: vi.fn(),
  deleteAccount: vi.fn(async () => ({ deletionDate: '2027-01-01T00:00:00Z' })),
  ...over,
});

describe('createAccountUseCases', () => {
  it('xóa tài khoản: dọn dữ liệu cục bộ sau khi server xác nhận; dọn lỗi không làm hỏng kết quả', async () => {
    const onDeleted = vi.fn(async () => Promise.reject(new Error('disk')));
    const uc = createAccountUseCases(repo(), { onDeleted });
    await expect(uc.deleteAccount({ kind: 'otp', code: '123456' })).resolves.toEqual({ deletionDate: '2027-01-01T00:00:00Z' });
    expect(onDeleted).toHaveBeenCalledOnce();
  });

  it('xóa tài khoản bị server từ chối: không dọn dữ liệu cục bộ', async () => {
    const onDeleted = vi.fn(async () => undefined);
    const uc = createAccountUseCases(repo({ deleteAccount: vi.fn(async () => Promise.reject(new Error('422'))) }), { onDeleted });
    await expect(uc.deleteAccount({ kind: 'password', password: 'x' })).rejects.toThrow();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
