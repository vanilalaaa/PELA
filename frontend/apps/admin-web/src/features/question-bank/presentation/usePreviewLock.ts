import { useCallback, useEffect, useRef, useState } from 'react'
import { mapImportError, needsReload, type ImportFailure } from '../application/importErrors'
import type { SyncStatus } from './useJobDraft'

interface Options<T> {
  /** Trạng thái tự lưu và lỗi tự lưu của `useJobDraft`. */
  status: SyncStatus
  syncFailure: ImportFailure | null
  discardPending: () => void
  reset: (items: T[]) => void
  /** Đọc lại bản xem trước từ server (bỏ qua cache). */
  fetchItems: () => Promise<T[]>
  /** Vừa khóa: đóng hộp thoại đang mở trên bản nháp cũ (vd. Xóa thẻ). */
  onLock?: () => void
  /** Tải lại thành công: xóa trạng thái cục bộ gắn với bản nháp cũ (lỗi server theo thẻ, đánh dấu audio…). */
  onReloaded?: () => void
}

/**
 * Khóa bản xem trước khi bản trên server vừa đổi ở nơi khác (409 `IMPORT_PREVIEW_CHANGED`, job không còn sửa được…), dùng chung
 * cho màn xem trước Writing và Listening:
 * - `fail(failure)`: hiện banner; lỗi cần tải lại thì khóa, hủy lần tự lưu đang chờ (`discardPending`) và gọi `onLock`.
 * - `stale`: đang khóa (kể cả khi tự lưu bị từ chối vì lỗi cần tải lại). Thẻ, Xóa, Lưu đều tắt.
 * - `reload()`: đọc lại job và thay toàn bộ thẻ; chỉ mở khóa khi thành công. Lỗi (vd. mất mạng) thì vẫn khóa và giữ chữ trên thẻ.
 */
export function usePreviewLock<T>({ status, syncFailure, discardPending, reset, fetchItems, onLock, onReloaded }: Options<T>) {
  const [banner, setBanner] = useState<ImportFailure | null>(null)
  const [locked, setLocked] = useState(false)
  const [reloading, setReloading] = useState(false)
  const callbacks = useRef({ fetchItems, onLock, onReloaded })
  useEffect(() => {
    callbacks.current = { fetchItems, onLock, onReloaded }
  })

  const fail = useCallback(
    (failure: ImportFailure) => {
      setBanner(failure)
      if (!needsReload(failure)) return
      setLocked(true)
      // Lần tự lưu đã hẹn (chữ gõ trước khi khóa) sẽ gửi bản nháp cũ đè lên bản của Admin khác: hủy, và không gửi gì thêm.
      discardPending()
      callbacks.current.onLock?.()
    },
    [discardPending],
  )

  const stale = locked || (status === 'failed' && syncFailure !== null && needsReload(syncFailure))

  const reload = useCallback(async () => {
    setReloading(true)
    try {
      reset(await callbacks.current.fetchItems())
      setBanner(null)
      setLocked(false)
      callbacks.current.onReloaded?.()
    } catch (error) {
      fail(mapImportError(error))
    } finally {
      setReloading(false)
    }
  }, [reset, fail])

  return { banner, setBanner, fail, stale, reload, reloading }
}
