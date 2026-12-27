/**
 * Hàng đợi PATCH tuần tự (UC-27): các thay đổi công tắc được gửi lên server đúng thứ tự bấm, mỗi lần một yêu cầu, nên PATCH
 * không tới server lệch thứ tự. Lưu lỗi thì chỉ trả về giá trị cũ cho khoá nào chưa bị lần bấm sau thay đổi; lần bấm sau
 * không bị ghi đè bởi việc hoàn tác của lần trước.
 */
export interface PatchRevert<T> {
  /** Các khoá cần trả về giá trị đã được server xác nhận gần nhất; `undefined` nghĩa là bỏ giá trị lạc quan (về giá trị đã tải). */
  revert: Partial<Record<keyof T, T[keyof T] | undefined>>;
}

export type PatchResult<T> = ({ ok: true } | ({ ok: false } & PatchRevert<T>));

export function createPatchQueue<T extends object>(send: (patch: Partial<T>) => Promise<unknown>) {
  let tail: Promise<unknown> = Promise.resolve();
  const latest: Partial<T> = {};
  const confirmed: Partial<T> = {};
  return {
    /** Gọi ngay khi người dùng bấm (giá trị lạc quan đã hiện); trả kết quả khi PATCH của lần bấm này xong. */
    submit(patch: Partial<T>): Promise<PatchResult<T>> {
      const keys = Object.keys(patch) as (keyof T)[];
      for (const k of keys) latest[k] = patch[k];
      const run = tail.then(
        () => send(patch),
        () => send(patch),
      );
      const result = run.then(
        (): PatchResult<T> => {
          for (const k of keys) confirmed[k] = patch[k];
          return { ok: true };
        },
        (): PatchResult<T> => {
          const revert: PatchRevert<T>['revert'] = {};
          // Chỉ hoàn tác khoá mà lần bấm này vẫn là lần mới nhất; có lần bấm sau thì lần đó tự quyết.
          for (const k of keys) if (latest[k] === patch[k]) revert[k] = confirmed[k];
          return { ok: false, revert };
        },
      );
      tail = result;
      return result;
    },
  };
}
