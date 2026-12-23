import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { mapImportError, type ImportFailure } from '../application/importErrors'

export const AUTOSAVE_MS = 800

export type SyncStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'failed'

interface Options<T, J> {
  jobId: string
  initial: T[]
  /** Khoá cache của job; phản hồi của server được đặt vào đây. */
  jobKey: QueryKey
  /** `PATCH …/preview`: gửi bản nháp, nhận job mới. */
  patch: (jobId: string, drafts: T[]) => Promise<J>
  /** Gộp phần do server tính (vd. đề trùng) vào bản nháp cục bộ sau mỗi lần lưu; trả `null` nếu không có gì đổi. Không đánh dấu chưa lưu. */
  onSynced?: (out: J, current: T[]) => T[] | null
}

/**
 * Bản nháp ở màn xem trước, dùng chung cho mọi loại nhập. Mỗi thay đổi tự lưu lên server sau 800 ms, tuần tự (bản mới nhất
 * thắng, không chồng yêu cầu). Phản hồi của server (lỗi theo dòng, trạng thái audio) được đặt vào cache của job; bản nháp cục bộ
 * không bị ghi đè khi đang gõ.
 */
export function useJobDraft<T, J>({ jobId, initial, jobKey, patch, onSynced }: Options<T, J>) {
  const qc = useQueryClient()
  const [drafts, setDrafts] = useState<T[]>(initial)
  const [status, setStatus] = useState<SyncStatus>('idle')
  const [failure, setFailure] = useState<ImportFailure | null>(null)
  const latest = useRef<T[] | null>(null)
  const current = useRef<T[]>(initial)
  const statusRef = useRef<SyncStatus>('idle')
  const timer = useRef<number | undefined>(undefined)
  const inflight = useRef<Promise<void> | null>(null)
  const dirty = useRef(false)
  /** Đã gọi `discardPending`: không gửi gì thêm, giữ trạng thái chưa lưu tới khi `reset`. */
  const held = useRef(false)
  const patchRef = useRef(patch)
  const keyRef = useRef(jobKey)
  const syncedRef = useRef(onSynced)
  useEffect(() => {
    patchRef.current = patch
    keyRef.current = jobKey
    syncedRef.current = onSynced
  })

  const run = useCallback(async () => {
    // Đang khóa (`discardPending`): không gửi gì, kể cả thay đổi đến sau khi khóa.
    while (dirty.current && !held.current) {
      dirty.current = false
      setStatus('saving')
      try {
        const out = await patchRef.current(jobId, latest.current ?? [])
        qc.setQueryData(keyRef.current, out)
        if (held.current) {
          // Chữ gõ sau yêu cầu này không được gửi: vẫn là chưa lưu.
          setStatus('dirty')
          return
        }
        const merged = syncedRef.current?.(out, current.current)
        if (merged) {
          current.current = merged
          latest.current = merged
          setDrafts(merged)
        }
        setFailure(null)
        setStatus(dirty.current ? 'dirty' : 'saved')
      } catch (error) {
        dirty.current = false
        setFailure(mapImportError(error))
        setStatus('failed')
        return
      }
    }
  }, [jobId, qc])

  /** Đẩy ngay các thay đổi chưa lưu (trước khi tạo audio, xử lý lại, lưu vào kho). Trả false nếu lưu thất bại hoặc đang khóa. */
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current)
    if (held.current) return false
    if (dirty.current && !inflight.current) inflight.current = run().finally(() => (inflight.current = null))
    await inflight.current
    // Bị khóa trong lúc chờ PATCH đang chạy: người gọi (Lưu, Xử lý lại, Tạo audio) không được đi tiếp.
    return !held.current && !dirty.current && statusRef.current !== 'failed'
  }, [run])

  useEffect(() => {
    statusRef.current = status
  }, [status])

  const update = useCallback(
    (change: T[] | ((prev: T[]) => T[])) => {
      const next = typeof change === 'function' ? change(current.current) : change
      current.current = next
      latest.current = next
      setDrafts(next)
      setStatus('dirty')
      // Đang khóa: chỉ đổi trên màn, không hẹn tự lưu (bản nháp cũ không được đè bản trên server).
      if (held.current) return
      dirty.current = true
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        if (!inflight.current) inflight.current = run().finally(() => (inflight.current = null))
      }, AUTOSAVE_MS)
    },
    [run],
  )

  /** Thay bản nháp bằng dữ liệu mới từ server (vd. sau "Xử lý lại"); không đánh dấu chưa lưu. */
  const replace = useCallback((next: T[]) => {
    current.current = next
    latest.current = next
    setDrafts(next)
  }, [])

  /**
   * Bỏ mọi thay đổi chưa lưu và lấy bản của server (vd. "Tải lại" sau 409 IMPORT_PREVIEW_CHANGED): hủy lần tự lưu đang chờ,
   * xóa lỗi, về trạng thái sạch. Sau đó không còn yêu cầu nào gửi bản nháp cũ.
   */
  const reset = useCallback((next: T[]) => {
    window.clearTimeout(timer.current)
    dirty.current = false
    held.current = false
    current.current = next
    latest.current = next
    setDrafts(next)
    setFailure(null)
    setStatus('idle')
  }, [])

  /**
   * Không gửi thêm bản nháp nào (bản trên server vừa đổi ở nơi khác, 409 IMPORT_PREVIEW_CHANGED): hủy lần tự lưu đang chờ,
   * dừng vòng lưu sau yêu cầu đang chạy; sau đó `update` không hẹn tự lưu và `flush` trả false. Giữ chữ trên thẻ và trạng thái
   * chưa lưu (rời trang vẫn hỏi) tới khi `reset`.
   */
  const discardPending = useCallback(() => {
    window.clearTimeout(timer.current)
    dirty.current = false
    held.current = true
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return { drafts, update, replace, reset, discardPending, flush, status, failure, hasUnsaved: status === 'dirty' || status === 'saving' || status === 'failed' }
}
