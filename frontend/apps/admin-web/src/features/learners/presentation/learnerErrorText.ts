import type { TFunction } from 'i18next'
import type { LearnerFailure } from '../application/learnerErrors'

/** Chữ hiển thị cho một lỗi thao tác tài khoản (vi.json `learners.errors.*`). */
export const learnerFailureText = (failure: LearnerFailure, t: TFunction): string => t(`learners.errors.${failure.kind}`)
