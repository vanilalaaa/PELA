import type { AccountRepository, DeleteResult, NewSessionTokens } from './AccountRepository';

export interface AccountUseCases extends AccountRepository {}

export interface AccountHooks {
  /** Lưu token mới của thiết bị hiện tại sau khi đổi mật khẩu. */
  onTokens: (tokens: NewSessionTokens) => Promise<void>;
  /** Xóa xong thì dọn mọi dữ liệu cục bộ của người dùng (BR-33). */
  onDeleted: () => Promise<void>;
}

export function createAccountUseCases(repo: AccountRepository, hooks: AccountHooks): AccountUseCases {
  return {
    ...repo,
    changePassword: async (input) => {
      const tokens = await repo.changePassword(input);
      // Token cũ đã bị thu hồi: phải lưu token mới ngay, nếu không lần gọi API kế tiếp sẽ đăng xuất.
      await hooks.onTokens(tokens);
      return tokens;
    },
    deleteAccount: async (confirmation): Promise<DeleteResult> => {
      const result = await repo.deleteAccount(confirmation);
      await hooks.onDeleted().catch(() => undefined);
      return result;
    },
  };
}
