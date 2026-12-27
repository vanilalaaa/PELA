import { z } from 'zod'

export const FULL_NAME_MAX = 100

/** Họ và tên của Admin (UC-17 bước 3; openapi `updateAdminMe`: bắt buộc, ≤ 100 ký tự). Mã lỗi dịch ở vi.json `profile.validation.*`. */
export const profileSchema = z.object({
  fullName: z.string().trim().min(1, 'nameRequired').max(FULL_NAME_MAX, 'nameTooLong'),
})

export type ProfileForm = z.infer<typeof profileSchema>
