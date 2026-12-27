import { describe, expect, it } from 'vitest'
import { errorClipCount, saveBlock } from './saveReadiness'
import type { AudioState, ImportJob } from './types'

const clip = (state: AudioState) => ({
  draft: { clipCode: 'c', row: 2, title: 't', topic: 'x', cefrLevel: 'A1', voices: {}, lines: [], questions: [] },
  audio: { state, durationSec: null, audioUrl: null, fingerprint: null, error: null },
  savedClipId: null,
})
const job = (states: AudioState[], status: ImportJob['status'] = 'preview_ready'): ImportJob => ({ jobId: 'j', status, attempts: 0, error: null, createdAt: '', finishedAt: null, clips: states.map(clip), clipCount: states.length, issues: [] })
const issue = (clipIndex: number) => ({ clipIndex, row: 2, column: 'title', code: 'TITLE_REQUIRED' })

describe('saveBlock', () => {
  it('mọi bài hết lỗi và audio ready → bật', () => expect(saveBlock(job(['ready', 'ready']), [])).toBeNull())
  it('còn lỗi → "Còn {n} lỗi" (ưu tiên hơn audio)', () => expect(saveBlock(job(['none']), [issue(0), issue(0)])).toEqual({ kind: 'issues', count: 2 }))
  it('còn bài đang tạo audio', () => expect(saveBlock(job(['ready', 'generating']), [])).toEqual({ kind: 'generating', count: 1 }))
  it('còn bài chưa có audio, cần tạo lại hoặc thất bại', () => expect(saveBlock(job(['none', 'stale', 'failed', 'ready']), [])).toEqual({ kind: 'audio', count: 3 }))
  it('job không còn sửa được (đã lưu, đã hủy, lỗi, đang xử lý) → chỉ xem', () => {
    for (const s of ['saved', 'cancelled', 'failed', 'queued', 'processing'] as const) expect(saveBlock(job(['ready'], s), [])).toEqual({ kind: 'readOnly' })
  })
  it('errorClipCount đếm số bài có lỗi', () => expect(errorClipCount([issue(0), issue(0), issue(2)])).toBe(2))
})
