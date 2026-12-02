import { useMemo, useState } from 'react'

export interface RowSelection {
  /** Id đang chọn, luôn là tập con của các dòng đang hiển thị. */
  selected: ReadonlySet<string>
  toggle: (id: string) => void
  /** Chọn hoặc bỏ chọn mọi dòng đang hiển thị. */
  setAll: (checked: boolean) => void
  clear: () => void
}

/**
 * Chọn nhiều dòng của bảng. Quy tắc (AGENTS): bỏ chọn khi `resetKey` đổi (đổi trang, bộ lọc, ô tìm, cỡ trang, sắp xếp);
 * sau mỗi lần có `rowIds` mới chỉ giữ id còn trong đó; trang gọi `clear()` sau khi thao tác hàng loạt xong.
 */
export function useRowSelection(rowIds: readonly string[], resetKey: string): RowSelection {
  const [store, setStore] = useState<{ key: string; ids: ReadonlySet<string> }>({ key: resetKey, ids: new Set() })
  // Đổi resetKey: bỏ chọn ngay trong lần render này (không để lộ một lần render với lựa chọn cũ).
  if (store.key !== resetKey) setStore({ key: resetKey, ids: new Set() })

  const selected = useMemo(() => {
    if (store.key !== resetKey) return new Set<string>()
    const visible = new Set(rowIds)
    return new Set([...store.ids].filter((id) => visible.has(id)))
  }, [store, resetKey, rowIds])

  return {
    selected,
    toggle: (id) =>
      setStore({ key: resetKey, ids: selected.has(id) ? new Set([...selected].filter((x) => x !== id)) : new Set([...selected, id]) }),
    setAll: (checked) => setStore({ key: resetKey, ids: checked ? new Set(rowIds) : new Set() }),
    clear: () => setStore({ key: resetKey, ids: new Set() }),
  }
}
