import type { ResendCooldownStore } from '../application/passwordResetCodes';

/** Mốc gửi lại mã khôi phục, theo email, chỉ trong bộ nhớ của phiên chạy app. */
export function createMemoryResendCooldownStore(): ResendCooldownStore {
  const until = new Map<string, number>();
  return {
    get: (email) => until.get(email) ?? null,
    set: (email, availableAtMs) => {
      until.set(email, availableAtMs);
    },
  };
}
