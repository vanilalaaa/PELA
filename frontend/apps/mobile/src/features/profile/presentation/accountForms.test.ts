import { describe, expect, it } from 'vitest';
import { changeEmailSchema, changePasswordSchema, currentPasswordSchema, deletePasswordSchema } from './accountForms';

const first = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? null : r.error?.issues[0]?.message);

describe('44 đổi mật khẩu', () => {
  it('mật khẩu hiện tại bắt buộc', () => {
    expect(first(currentPasswordSchema.safeParse({ currentPassword: '' }))).toBe('required');
    expect(currentPasswordSchema.safeParse({ currentPassword: 'x' }).success).toBe(true);
  });
  it('mật khẩu mới: yếu, không khớp, trùng mật khẩu hiện tại', () => {
    const s = changePasswordSchema('Abcdef12');
    expect(first(s.safeParse({ password: 'abc', confirmPassword: 'abc' }))).toBe('weakPassword');
    expect(first(s.safeParse({ password: 'Newpass123', confirmPassword: 'Newpass124' }))).toBe('passwordMismatch');
    expect(first(s.safeParse({ password: 'Abcdef12', confirmPassword: 'Abcdef12' }))).toBe('samePassword');
    expect(s.safeParse({ password: 'Newpass123', confirmPassword: 'Newpass123' }).success).toBe(true);
  });
});

describe('45 đổi email', () => {
  const s = changeEmailSchema('Learner@Example.com');
  it('hợp lệ, ≤ 150, khác email hiện tại', () => {
    expect(first(s.safeParse({ email: '', password: 'x' }))).toBe('required');
    expect(first(s.safeParse({ email: 'khong-hop-le', password: 'x' }))).toBe('invalidEmail');
    expect(first(s.safeParse({ email: ` ${'a'.repeat(150)}@x.vn`, password: 'x' }))).toBe('emailTooLong');
    expect(first(s.safeParse({ email: ' learner@example.com ', password: 'x' }))).toBe('sameEmail');
    expect(first(s.safeParse({ email: 'moi@example.com', password: '' }))).toBe('required');
    expect(s.safeParse({ email: 'moi@example.com', password: 'x' }).success).toBe(true);
  });
});

describe('46b xóa tài khoản', () => {
  it('cần mật khẩu', () => {
    expect(first(deletePasswordSchema.safeParse({ password: '' }))).toBe('required');
    expect(deletePasswordSchema.safeParse({ password: 'x' }).success).toBe(true);
  });
});
