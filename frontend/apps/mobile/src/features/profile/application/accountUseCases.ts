import type { AccountRepository, DeleteResult } from './AccountRepository';

export interface AccountUseCases extends AccountRepository {}

export interface AccountHooks {
  /** Xóa xong thì dọn mọi dữ liệu cục bộ của người dùng (BR-33). */
  onDeleted: () => Promise<void>;
}

export function createAccountUseCases(repo: AccountRepository, hooks: AccountHooks): AccountUseCases {
  return {
    ...repo,
    deleteAccount: async (confirmation): Promise<DeleteResult> => {
      const result = await repo.deleteAccount(confirmation);
      await hooks.onDeleted().catch(() => undefined);
      return result;
    },
  };
}
