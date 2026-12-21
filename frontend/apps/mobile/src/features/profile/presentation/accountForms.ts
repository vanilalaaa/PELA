/**
 * Luật form tài khoản (UC-04: Profile.Edit.Password, Profile.Edit.Email, Account.Delete). Hàm thuần, có test.
 * Thông điệp là key i18n dưới `account.error`; màn tự dịch.
 */
import { z } from 'zod';
import { isDeleteWord } from '../application/accountRules';
import { EMAIL_MAX, newPasswordRule } from '../../auth/presentation/authForms';

/** Bước 1 của 44: mật khẩu hiện tại. */
export const currentPasswordSchema = z.object({ currentPassword: z.string().min(1, 'required') });
export type CurrentPasswordForm = z.infer<typeof currentPasswordSchema>;

/** Bước 2 của 44: mật khẩu mới theo luật đăng ký, khác mật khẩu hiện tại, khớp xác nhận. */
export const changePasswordSchema = (current: string) =>
  z
    .object({ password: newPasswordRule, confirmPassword: z.string().min(1, 'required') })
    .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'passwordMismatch' })
    .refine((d) => d.password !== current, { path: ['password'], message: 'samePassword' });
export type ChangePasswordForm = z.infer<ReturnType<typeof changePasswordSchema>>;

/** 45: email mới hợp lệ, ≤ 150 ký tự, khác email hiện tại (không phân biệt hoa thường). */
export const changeEmailSchema = (currentEmail: string) =>
  z.object({
    email: z
      .string()
      .trim()
      .min(1, 'required')
      .max(EMAIL_MAX, 'emailTooLong')
      .pipe(z.email('invalidEmail'))
      .refine((v) => v.toLowerCase() !== currentEmail.trim().toLowerCase(), 'sameEmail'),
    /** Mật khẩu để xác thực lại (`POST /me/reauth`, purpose change_email). */
    password: z.string().min(1, 'required'),
  });
export type ChangeEmailForm = z.infer<ReturnType<typeof changeEmailSchema>>;

/** 46b cho tài khoản Google chưa có mật khẩu (CO-6): gõ XÓA để xác nhận. */
export const deleteTextSchema = z.object({ password: z.string().refine((v) => isDeleteWord(v), 'confirmWord') });

/** 46b: mật khẩu xác nhận xóa tài khoản. */
export const deletePasswordSchema = z.object({ password: z.string().min(1, 'required') });
export type DeletePasswordForm = z.infer<typeof deletePasswordSchema>;
