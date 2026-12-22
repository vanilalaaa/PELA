import type { components } from '@pela/api-contract'
import type { AdminAccount } from '../application/types'

/** DTO → domain: chỉ đổi tên trường; `status` giữ nguyên như server trả. */
export function toAdminAccount(dto: components['schemas']['AdminUserRow']): AdminAccount {
  return {
    userId: dto.userId,
    fullName: dto.fullName?.trim() || dto.email || dto.userId,
    email: dto.email ?? null,
    username: dto.username ?? null,
    avatarUrl: dto.avatarUrl ?? null,
    status: dto.status,
    joinedAt: dto.createdAt,
  }
}
