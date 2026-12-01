import type { AccountRepository, DeleteResult } from './AccountRepository';

export interface AccountUseCases extends Omit<AccountRepository, 'deleteAccount'> {
  /** Xóa xong thì dọn dữ liệu cục bộ của người dùng (token, ảnh chụp, tiến độ dở). */
  deleteAccount(password: string): Promise<DeleteResult>;
}

export function createAccountUseCases(repo: AccountRepository, onDeleted: () => Promise<void>): AccountUseCases {
  return {
    ...repo,
    deleteAccount: async (password) => {
      const result = await repo.deleteAccount(password);
      await onDeleted().catch(() => undefined);
      return result;
    },
  };
}
