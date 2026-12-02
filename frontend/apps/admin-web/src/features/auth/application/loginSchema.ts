import { z } from 'zod'

/**
 * Luật form đăng nhập Admin (UC-15 bước 1, UI-2): email bắt buộc, đúng định dạng; mật khẩu bắt buộc
 * (không kiểm độ mạnh, vì mật khẩu do nhóm phát triển cấp). Thông điệp là khóa trong vi.json `login.validation.*`.
 */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'emailRequired')
    .pipe(z.email('emailInvalid')),
  password: z.string().min(1, 'passwordRequired'),
})

export type LoginForm = z.infer<typeof loginSchema>
