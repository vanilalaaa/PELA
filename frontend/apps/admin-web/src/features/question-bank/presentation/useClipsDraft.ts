import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useUseCases } from '@/app/useCases'
import { mapImportError, type ImportFailure } from '../application/importErrors'
import type { ImportJob, ListeningClipDraft } from '../application/types'
import { listeningKeys } from './useListeningData'

export const AUTOSAVE_MS = 800

export type SyncStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'failed'

/**
 * Bản nháp các bài nghe ở màn xem trước. Mỗi thay đổi tự lưu lên server (`PATCH …/preview`) sau 800 ms, tuần tự (bản mới nhất
 * thắng, không chồng yêu cầu). Phản hồi của server (lỗi theo dòng, trạng thái audio) được đặt vào cache của job; bản nháp cục bộ
 * không bị ghi đè khi đang gõ.
 */
export function useClipsDraft(job: ImportJob) {
  const { listening } = useUseCases()
  const qc = useQueryClient()
  const [drafts, setDrafts] = useState<ListeningClipDraft[]>(() => job.clips.map((c) => c.draft))
  const [status, setStatus] = useState<SyncStatus>('idle')
  const [failure, setFailure] = useState<ImportFailure | null>(null)
  const latest = useRef<ListeningClipDraft[] | null>(null)
  const statusRef = useRef<SyncStatus>('idle')
  const timer = useRef<number | undefined>(undefined)
  const inflight = useRef<Promise<void> | null>(null)
  const dirty = useRef(false)
  const jobId = job.jobId

  const run = useCallback(async () => {
    while (dirty.current) {
      dirty.current = false
      setStatus('saving')
      try {
        const out = await listening.import.patchPreview(jobId, latest.current ?? [])
        qc.setQueryData(listeningKeys.job(jobId), out)
        setFailure(null)
        setStatus(dirty.current ? 'dirty' : 'saved')
      } catch (error) {
        dirty.current = false
        setFailure(mapImportError(error))
        setStatus('failed')
        return
      }
    }
  }, [jobId, listening.import, qc])

  /** Đẩy ngay các thay đổi chưa lưu (trước khi tạo audio, xử lý lại, lưu vào kho). Trả false nếu lưu thất bại. */
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current)
    if (dirty.current && !inflight.current) inflight.current = run().finally(() => (inflight.current = null))
    await inflight.current
    return !dirty.current && statusRef.current !== 'failed'
  }, [run])

  useEffect(() => {
    statusRef.current = status
  }, [status])

  const update = useCallback(
    (next: ListeningClipDraft[]) => {
      latest.current = next
      dirty.current = true
      setDrafts(next)
      setStatus('dirty')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        if (!inflight.current) inflight.current = run().finally(() => (inflight.current = null))
      }, AUTOSAVE_MS)
    },
    [run],
  )

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return { drafts, update, flush, status, failure, hasUnsaved: status === 'dirty' || status === 'saving' || status === 'failed' }
}
