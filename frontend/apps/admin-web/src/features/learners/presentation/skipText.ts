import type { TFunction } from 'i18next'
import type { SkipCount } from '../application/learnersUseCases'

/** "2 tài khoản đang bị đình chỉ, 1 tài khoản chờ xóa" từ số bỏ qua theo lý do (vi.json `learners.skip.*`). */
export const skipText = (skipped: readonly SkipCount[], t: TFunction): string => skipped.map((s) => t(`learners.skip.${s.reason}`, { count: s.count })).join(', ')
