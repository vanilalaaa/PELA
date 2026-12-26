// @vitest-environment node
import { ApiRequestError } from '@pela/api-contract'
import errorsCsv from '@pela/fixtures/mock/listening-import-errors.csv?raw'
import badColumnsCsv from '@pela/fixtures/mock/listening-import-bad-columns.csv?raw'
import ttsFailCsv from '@pela/fixtures/mock/listening-import-ttsfail.csv?raw'
import noUrlCsv from '@pela/fixtures/mock/listening-import-nourl.csv?raw'
import sampleCsv from '@pela/fixtures/mock/listening-import.csv?raw'
import { describe, expect, it } from 'vitest'
import { mapImportError } from '../../application/importErrors'
import { saveBlock } from '../../application/saveReadiness'
import type { ImportJob, ListeningListQuery } from '../../application/types'
import { createMockListening, type MockListening } from './createMockListening'
import { AUDIO_MATCH, createMockListeningServer } from './mockListeningServer'
import type { StorageLike } from './mockListeningStore'

const header = sampleCsv.split(/\r?\n/)[0]!
/** n clip đầu của CSV mẫu (giữ nguyên dòng tiêu đề). */
function firstClips(n: number): string {
  const lines = sampleCsv.split(/\r?\n/).slice(1).filter(Boolean)
  const codes: string[] = []
  const out = [header]
  for (const l of lines) {
    const code = l.split(',')[0]!
    if (!codes.includes(code)) codes.push(code)
    if (codes.length > n) break
    out.push(l)
  }
  return out.join('\r\n')
}
const file = (text: string, name = 'import.csv') => new File([text], name, { type: 'text/csv' })
const query = (over: Partial<ListeningListQuery> = {}): ListeningListQuery => ({ q: '', topic: null, cefrLevel: null, status: null, sort: null, page: 1, pageSize: 20, ...over })

async function ready(m: MockListening, text: string): Promise<ImportJob> {
  const queued = await m.import.uploadImport(file(text))
  expect(queued.status).toBe('queued')
  return m.import.getImport(queued.jobId)
}
const failureOf = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    expect(e).toBeInstanceOf(ApiRequestError)
    return { error: e as ApiRequestError, failure: mapImportError(e) }
  }
  throw new Error('expected rejection')
}

/** Đặt giọng hợp lệ cho mọi người nói của clip `i` rồi tạo audio. */
async function voiceAndGenerate(m: MockListening, job: ImportJob, i = 0) {
  const clips = job.clips.map((c) => c.draft)
  const speakers = [...new Set(clips[i]!.lines.map((l) => l.speaker))]
  clips[i]!.voices = Object.fromEntries(speakers.map((s, k) => [s, k === 0 ? 'Kore' : 'Puck']))
  await m.import.patchPreview(job.jobId, clips)
  return m.import.generateAudio(job.jobId, i)
}

describe('mock Listening: tải lên và job', () => {
  it('tải CSV hợp lệ → 202 queued rồi preview_ready, lỗi theo dòng rỗng, chưa có audio', async () => {
    const m = createMockListening()
    const job = await ready(m, firstClips(3))
    expect(job.status).toBe('preview_ready')
    expect(job.clips).toHaveLength(3)
    expect(job.clips.every((c) => c.audio.state === 'none')).toBe(true)
    expect(job.issues).toEqual([])
  })

  it('job đi qua queued → processing → preview_ready theo thời gian', async () => {
    let t = 1_000
    const m = createMockListening({ now: () => t, jobQueuedMs: 500, jobProcessingMs: 1000 })
    const { jobId } = await m.import.uploadImport(file(firstClips(1)))
    expect((await m.import.getImport(jobId)).status).toBe('queued')
    t += 600
    expect((await m.import.getImport(jobId)).status).toBe('processing')
    t += 1000
    expect((await m.import.getImport(jobId)).status).toBe('preview_ready')
  })

  it('sai đuôi, quá dung lượng, rỗng → 422 đúng mã và đúng ánh xạ lỗi', async () => {
    const m = createMockListening()
    const wrongType = await failureOf(m.import.uploadImport(file('a', 'x.txt')))
    expect(wrongType.error.status).toBe(422)
    expect(wrongType.failure).toEqual({ kind: 'unsupportedType' })
    const big = await failureOf(m.import.uploadImport(file('x'.repeat(2 * 1024 * 1024 + 1))))
    expect(big.failure).toEqual({ kind: 'fileTooLarge', maxMb: 2 })
    expect((await failureOf(m.import.uploadImport(file('')))).failure).toEqual({ kind: 'fileEmpty' })
  })

  it('sai cột → job failed kèm mã WRONG_COLUMNS; CSV nhiều lỗi → preview_ready kèm lỗi theo dòng và cột', async () => {
    const m = createMockListening()
    const failed = await ready(m, badColumnsCsv)
    expect(failed.status).toBe('failed')
    expect(failed.error).toBe('WRONG_COLUMNS')
    const bad = await ready(m, errorsCsv)
    expect(bad.status).toBe('preview_ready')
    const codes = bad.issues.map((i) => i.code)
    expect(codes).toEqual(expect.arrayContaining(['TOO_MANY_SPEAKERS', 'NO_QUESTIONS', 'OPTIONS_NOT_DISTINCT', 'ANSWER_INVALID', 'FILL_BLANK_NO_BLANK', 'CEFR_INVALID', 'VOICE_REQUIRED']))
    expect(bad.issues.find((i) => i.code === 'ANSWER_INVALID')).toMatchObject({ column: 'answer', row: expect.any(Number) })
  })

  it('job không tồn tại → 404 IMPORT_JOB_NOT_FOUND', async () => {
    const m = createMockListening()
    expect((await failureOf(m.import.getImport('00000000-0000-4000-8000-000000000000'))).failure).toEqual({ kind: 'notFound' })
  })

  it('kho sống qua lần tải lại trang khi có storage', async () => {
    const mem = new Map<string, string>()
    const storage: StorageLike = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) }
    const first = createMockListening({ storage })
    const { jobId } = await first.import.uploadImport(file(firstClips(1)))
    const second = createMockListening({ storage })
    expect((await second.import.getImport(jobId)).clips).toHaveLength(1)
  })
})

describe('mock Listening: tạo audio và dấu vân tay', () => {
  it('thiếu giọng → 422 VOICE_REQUIRED; bài còn lỗi → 422 LISTENING_CLIP_INVALID', async () => {
    const m = createMockListening()
    const bad = await ready(m, errorsCsv)
    const okIndex = bad.clips.findIndex((c) => c.draft.clipCode === 'E-CEFR-01')
    expect((await failureOf(m.import.generateAudio(bad.jobId, okIndex))).failure).toMatchObject({ kind: 'voiceRequired' })
    const noQuestions = bad.clips.findIndex((c) => c.draft.clipCode === 'E-NOQ-01')
    const failure = (await failureOf(m.import.generateAudio(bad.jobId, noQuestions))).failure
    expect(failure.kind === 'voiceRequired' || failure.kind === 'clipInvalid').toBe(true)
  })

  it('tạo audio → ready; đổi lời thoại/giọng/cấp → stale; đổi tiêu đề, topic, câu hỏi → vẫn ready', async () => {
    const m = createMockListening()
    const job = await ready(m, firstClips(2))
    const audio = await voiceAndGenerate(m, job, 0)
    expect(audio).toMatchObject({ clipIndex: 0, attempts: 1 })
    let current = await m.import.getImport(job.jobId)
    expect(current.clips[0]!.audio).toMatchObject({ state: 'ready', audioUrl: expect.stringContaining('data:audio/wav') })

    const drafts = current.clips.map((c) => c.draft)
    drafts[0]!.title = 'Tiêu đề khác'
    drafts[0]!.topic = 'Travel'
    drafts[0]!.questions[0]!.explanation = 'Giải thích khác'
    current = await m.import.patchPreview(job.jobId, drafts)
    expect(current.clips[0]!.audio.state).toBe('ready')

    drafts[0]!.lines[0]!.en += ' Really.'
    current = await m.import.patchPreview(job.jobId, drafts)
    expect(current.clips[0]!.audio.state).toBe('stale')

    const again = await m.import.generateAudio(job.jobId, 0)
    expect(again.attempts).toBe(2)
    current = await m.import.getImport(job.jobId)
    expect(current.clips[0]!.audio.state).toBe('ready')
    drafts[0]!.voices = { ...drafts[0]!.voices, A: 'Zephyr' }
    expect((await m.import.patchPreview(job.jobId, drafts)).clips[0]!.audio.state).toBe('stale')
    drafts[0]!.voices = { ...drafts[0]!.voices, A: 'Kore' }
    drafts[0]!.cefrLevel = 'B2'
    expect((await m.import.patchPreview(job.jobId, drafts)).clips[0]!.audio.state).toBe('stale')
  })

  describe('audio sau PATCH preview (AUDIO_MATCH, API-39)', () => {
    async function threeWithAudio(m: MockListening) {
      const job = await ready(m, firstClips(3))
      await voiceAndGenerate(m, job, 0)
      await voiceAndGenerate(m, await m.import.getImport(job.jobId), 1)
      await voiceAndGenerate(m, await m.import.getImport(job.jobId), 2)
      return m.import.getImport(job.jobId)
    }

    it('mặc định gán theo vị trí: xóa bài ở giữa thì các bài phía sau thành "Cần tạo lại audio"', async () => {
      expect(AUDIO_MATCH).toBe('position')
      const m = createMockListening()
      const before = await threeWithAudio(m)
      expect(before.clips.map((c) => c.audio.state)).toEqual(['ready', 'ready', 'ready'])
      const after = await m.import.patchPreview(before.jobId, [before.clips[0]!.draft, before.clips[2]!.draft])
      expect(after.clips.map((c) => c.draft.clipCode)).toEqual([before.clips[0]!.draft.clipCode, before.clips[2]!.draft.clipCode])
      expect(after.clips.map((c) => c.audio.state)).toEqual(['ready', 'stale'])
      expect(saveBlock(after, [])).toEqual({ kind: 'audio', count: 1 })
    })

    it('xóa bài đầu: mọi bài sau đều lệch (nhận audio của bài đứng trước vị trí của nó)', async () => {
      const m = createMockListening()
      const before = await threeWithAudio(m)
      const after = await m.import.patchPreview(before.jobId, before.clips.slice(1).map((c) => c.draft))
      expect(after.clips.map((c) => c.audio.state)).toEqual(['stale', 'stale'])
    })

    it('sửa lời thoại một bài (không xóa): chỉ bài đó thành "Cần tạo lại"', async () => {
      const m = createMockListening()
      const before = await threeWithAudio(m)
      const drafts = before.clips.map((c) => c.draft)
      drafts[1]!.lines[0]!.en = 'Something else entirely.'
      const after = await m.import.patchPreview(before.jobId, drafts)
      expect(after.clips.map((c) => c.audio.state)).toEqual(['ready', 'stale', 'ready'])
    })

    it('cờ fingerprint (khi backend đổi cách gán): xóa bài ở giữa không làm lệch audio của bài sau', async () => {
      const m = createMockListening({ audioMatch: 'fingerprint' })
      const before = await threeWithAudio(m)
      const after = await m.import.patchPreview(before.jobId, [before.clips[0]!.draft, before.clips[2]!.draft])
      expect(after.clips.map((c) => c.audio.state)).toEqual(['ready', 'ready'])
      expect(after.clips.map((c) => c.audio.fingerprint)).toEqual([before.clips[0]!.audio.fingerprint, before.clips[2]!.audio.fingerprint])
    })
  })

  it('audio khớp nhưng server không trả audioUrl: vẫn "ready", lưu được vào kho', async () => {
    const m = createMockListening()
    const job = await ready(m, noUrlCsv)
    const noUrlIdx = job.clips.findIndex((c) => c.draft.clipCode.includes('NOURL'))
    await voiceAndGenerate(m, job, noUrlIdx)
    await voiceAndGenerate(m, await m.import.getImport(job.jobId), 1 - noUrlIdx)
    const after = await m.import.getImport(job.jobId)
    expect(after.clips[noUrlIdx]!.audio).toMatchObject({ state: 'ready', audioUrl: null })
    expect(after.clips[1 - noUrlIdx]!.audio.audioUrl).toEqual(expect.stringContaining('data:audio/wav'))
    expect(saveBlock(after, [])).toBeNull()
    const saved = await m.import.save(job.jobId)
    expect(saved.clipIds).toHaveLength(2)
  })

  it('PATCH không còn bài nào → 422 NO_CLIPS', async () => {
    const m = createMockListening()
    const job = await ready(m, firstClips(1))
    expect((await failureOf(m.import.patchPreview(job.jobId, []))).failure).toEqual({ kind: 'noClips' })
  })

  it('tạo audio lỗi → 503 TTS_FAILED (lỗi chỉ báo theo request, server không lưu trạng thái "lỗi"); 429 TTS_RATE_LIMITED → rateLimited (API-92)', async () => {
    const m = createMockListening()
    const job = await ready(m, ttsFailCsv)
    const failIdx = job.clips.findIndex((c) => c.draft.clipCode.includes('TTSFAIL'))
    const rateIdx = job.clips.findIndex((c) => c.draft.clipCode.includes('TTS429'))
    const f = await failureOf(voiceAndGenerate(m, job, failIdx))
    expect(f.error).toMatchObject({ status: 503, code: 'TTS_FAILED', details: { kind: 'UPSTREAM_ERROR' } })
    expect(f.failure).toEqual({ kind: 'ttsFailed' })
    expect((await m.import.getImport(job.jobId)).clips[failIdx]!.audio.state).toBe('none')
    const r = await failureOf(voiceAndGenerate(m, await m.import.getImport(job.jobId), rateIdx))
    expect(r.error).toMatchObject({ status: 429, code: 'TTS_RATE_LIMITED', retryAfterSec: 60, details: { dailyQuotaExhausted: false } })
    expect(r.failure).toEqual({ kind: 'rateLimited' })
  })

  it('tạo audio là request đồng bộ: server không có trạng thái "generating", GET job giữa chừng vẫn thấy trạng thái cũ', async () => {
    const m = createMockListening({ ttsMs: 50 })
    const job = await ready(m, firstClips(1))
    const clips = job.clips.map((c) => c.draft)
    clips[0]!.voices = { A: 'Kore', B: 'Puck' }
    await m.import.patchPreview(job.jobId, clips)
    const pendingCall = m.import.generateAudio(job.jobId, 0)
    await new Promise((r) => setTimeout(r, 10))
    const mid = await m.import.getImport(job.jobId)
    expect(mid.clips[0]!.audio.state).toBe('none')
    expect(saveBlock(mid, [])).toEqual({ kind: 'audio', count: 1 })
    await pendingCall
    expect((await m.import.getImport(job.jobId)).clips[0]!.audio.state).toBe('ready')
  })
})

describe('mock Listening: lưu vào kho (một giao dịch)', () => {
  it('còn lỗi → 422 IMPORT_HAS_ERRORS; audio chưa khớp → 409 AUDIO_OUT_OF_DATE; không bài nào được lưu', async () => {
    const m = createMockListening()
    const total = (await m.catalog.listClips(query())).total
    const bad = await ready(m, errorsCsv)
    const f = await failureOf(m.import.save(bad.jobId))
    expect(f.error.status).toBe(422)
    expect(f.failure).toMatchObject({ kind: 'hasErrors' })

    const job = await ready(m, firstClips(2))
    await voiceAndGenerate(m, job, 0)
    const out = await failureOf(m.import.save(job.jobId))
    expect(out.error.status).toBe(409)
    expect(out.failure).toEqual({ kind: 'audioOutOfDate', clipIndexes: [1] })
    expect((await m.catalog.listClips(query())).total).toBe(total)
    expect((await m.import.getImport(job.jobId)).status).toBe('preview_ready')
  })

  it('bản xem trước bị sửa trong lúc lưu → 409 IMPORT_PREVIEW_CHANGED, không lưu gì; lưu lại thì được (#51)', async () => {
    let editByB: (() => Promise<unknown>) | null = null
    const m = createMockListening({ whileSaving: async () => void (await editByB?.()) })
    const job = await ready(m, firstClips(2))
    await voiceAndGenerate(m, job, 0)
    const withAudio = await voiceAndGenerate(m, await m.import.getImport(job.jobId), 1).then(() => m.import.getImport(job.jobId))
    const total = (await m.catalog.listClips(query())).total
    // Phiên khác sửa câu hỏi (không đổi audio) trong lúc đang lưu.
    const edited = withAudio.clips.map((c) => c.draft)
    edited[1] = { ...edited[1]!, questions: edited[1]!.questions.map((q, i) => (i === 0 ? { ...q, text: `${q.text} (B)` } : q)) }
    editByB = () => m.import.patchPreview(job.jobId, edited)
    expect((await failureOf(m.import.save(job.jobId))).failure).toEqual({ kind: 'previewChanged' })
    editByB = null
    expect((await m.import.getImport(job.jobId)).status).toBe('preview_ready')
    expect((await m.catalog.listClips(query())).total).toBe(total)
    expect((await m.import.save(job.jobId)).clipIds).toHaveLength(2)
  })

  it('đủ audio → lưu cả job, bài mới vào cuối nhóm topic + level, job saved và không sửa được nữa', async () => {
    const m = createMockListening()
    const job = await ready(m, firstClips(2))
    await voiceAndGenerate(m, job, 0)
    await voiceAndGenerate(m, await m.import.getImport(job.jobId), 1)
    const total = (await m.catalog.listClips(query())).total
    const saved = await m.import.save(job.jobId)
    expect(saved.clipIds).toHaveLength(2)
    expect((await m.catalog.listClips(query())).total).toBe(total + 2)
    const after = await m.import.getImport(job.jobId)
    expect(after.status).toBe('saved')
    expect(after.clips.map((c) => c.savedClipId)).toEqual(saved.clipIds)
    const clip = await m.import.getClip(saved.clipIds[0]!)
    const group = (await m.catalog.listClips(query({ topic: clip.topic, cefrLevel: clip.cefrLevel, sort: { field: 'orderIndex', dir: 'asc' } }))).items
    expect(group.at(-1)!.orderIndex).toBeGreaterThanOrEqual(group.length)
    expect((await failureOf(m.import.patchPreview(job.jobId, after.clips.map((c) => c.draft)))).failure).toEqual({ kind: 'notEditable' })
  })

  it('Hủy nhập: cancelled, xóa audio nháp, không sửa/tạo audio/lưu được; Xử lý lại một mục giữ job', async () => {
    const m = createMockListening()
    const job = await ready(m, firstClips(1))
    await voiceAndGenerate(m, job, 0)
    expect((await m.import.reprocess(job.jobId, 0)).status).toBe('preview_ready')
    expect((await m.import.reprocess(job.jobId, null)).status).toBe('preview_ready')
    expect((await failureOf(m.import.reprocess(job.jobId, 9))).failure).toEqual({ kind: 'notFound' })
    const cancelled = await m.import.cancel(job.jobId)
    expect(cancelled.status).toBe('cancelled')
    expect(cancelled.clips.every((c) => c.audio.state === 'none')).toBe(true)
    expect((await failureOf(m.import.generateAudio(job.jobId, 0))).failure).toEqual({ kind: 'notEditable' })
    expect((await failureOf(m.import.save(job.jobId))).failure).toEqual({ kind: 'notEditable' })
    expect((await failureOf(m.import.cancel(job.jobId))).failure).toEqual({ kind: 'notCancellable' })
  })
})

describe('mock Listening: danh sách, thứ tự và bài đã lưu', () => {
  it('sắp xếp (enum openapi, API-77): nhận trường bài nghe kể cả orderIndex; trường Writing, trường lạ hoặc taskType → 422', async () => {
    const m = createMockListening()
    for (const field of ['title', 'topic', 'cefrLevel', 'questionCount', 'durationSec', 'orderIndex', 'createdAt']) {
      expect((await m.catalog.listClips(query({ sort: { field, dir: 'asc' } }))).total).toBeGreaterThan(0)
    }
    // Gọi thẳng server giả: repository đã lọc trường trước khi gửi.
    const server = createMockListeningServer()
    const get = (q: string) => server.fetch(new Request(`http://mock.pela.local/v1/admin/question-bank?skill=listening&${q}`))
    for (const field of ['taskType', 'minWords', 'audioStatus']) {
      const res = await get(`sort=${field}:asc`)
      expect(res.status, field).toBe(422)
      expect((await res.json()).error).toMatchObject({ code: 'VALIDATION_FAILED', details: [{ field: 'sort', code: 'INVALID' }] })
    }
    const withTaskType = await get('taskType=email')
    expect(withTaskType.status).toBe(422)
    expect((await withTaskType.json()).error).toMatchObject({ code: 'VALIDATION_FAILED', details: [{ field: 'taskType', code: 'INVALID' }] })
  })

  it('2 bài seed chưa có audio (pending://) hiện hasAudio=false, các bài còn lại có audio; lọc, tìm không dấu, sắp xếp, phân trang', async () => {
    const m = createMockListening()
    const all = await m.catalog.listClips(query({ pageSize: 100 }))
    const seed = all.items.filter((i) => i.title === 'At the check-in desk' || i.title === 'Moving the team meeting')
    expect(seed).toHaveLength(2)
    expect(seed.every((i) => !i.hasAudio)).toBe(true)
    expect(all.items.filter((i) => i.hasAudio).length).toBeGreaterThan(5)
    const found = await m.catalog.listClips(query({ q: 'CHECK-IN' }))
    expect(found.items.map((i) => i.title)).toContain('At the check-in desk')
    const travel = await m.catalog.listClips(query({ topic: 'Travel', status: 'published' }))
    expect(travel.items.every((i) => i.topic === 'Travel' && i.status === 'published')).toBe(true)
    const page1 = await m.catalog.listClips(query({ pageSize: 5 }))
    expect(page1.items).toHaveLength(5)
    expect(page1.total).toBe(all.total)
    const asc = await m.catalog.listClips(query({ sort: { field: 'title', dir: 'asc' }, pageSize: 100 }))
    expect(asc.items.map((i) => i.title)).toEqual([...asc.items.map((i) => i.title)].sort((a, b) => a.localeCompare(b, 'vi')))
  })

  it('sửa bài chưa có audio bắt buộc có giọng và audioToken; không đưa pending:// vào audioUrl', async () => {
    const m = createMockListening()
    const id = 'c1100000-0000-4000-8000-000000000001'
    const clip = await m.import.getClip(id)
    expect(clip).toMatchObject({ hasAudio: false, audioUrl: null, voices: {} })
    const update = { title: 'At the check-in desk (đã sửa)' }
    // chưa có giọng: không lưu được (thiếu voice), kể cả chỉ đổi tiêu đề
    const noVoice = (await failureOf(m.import.updateClip(id, update))).failure
    expect(noVoice).toMatchObject({ kind: 'clipInvalid' })
    expect((noVoice as { issues: { code: string }[] }).issues.map((i) => i.code)).toContain('VOICE_REQUIRED')
    // đã chọn giọng nhưng chưa tạo audio: phải tạo audio (audioToken) trước khi lưu
    expect((await failureOf(m.import.updateClip(id, { ...update, voices: { Agent: 'Kore', Traveller: 'Puck' } }))).failure).toEqual({ kind: 'regenerationRequired' })
    const lines = clip.lines
    expect((await failureOf(m.import.previewClipAudio(id, { Agent: 'Kore' }, lines))).failure).toMatchObject({ kind: 'voiceRequired', speaker: 'Traveller' })
    const preview = await m.import.previewClipAudio(id, { Agent: 'Kore', Traveller: 'Puck' }, lines)
    const saved = await m.import.updateClip(id, { ...update, voices: { Agent: 'Kore', Traveller: 'Puck' }, audioToken: preview.audioToken })
    expect(saved).toMatchObject({ title: 'At the check-in desk (đã sửa)', hasAudio: true })
    expect(saved.audioUrl).toContain('data:audio/wav')
    // đổi tiêu đề và giải thích sau đó không cần tạo lại audio
    const q = saved.questions[0]!
    const again = await m.import.updateClip(id, { title: 'Khác', questions: [{ questionId: q.questionId, text: q.text, options: q.options, answer: q.answer as 'A', explanation: 'Mới', evidenceLine: 1 }] })
    expect(again.questions[0]!.explanation).toBe('Mới')
    expect(again.questions[0]!.evidenceLine).toBe(1)
    // đổi lời thoại thì phải tạo lại
    const newLines = saved.lines.map((l, i) => (i === 0 ? { ...l, en: l.en + ' Please.' } : l))
    expect((await failureOf(m.import.updateClip(id, { lines: newLines }))).failure).toEqual({ kind: 'regenerationRequired' })
    expect((await failureOf(m.import.updateClip(id, { lines: newLines, audioToken: preview.audioToken }))).failure).toEqual({ kind: 'regenerationRequired' })
  })

  describe('đổi topic, level của bài đã lưu (API-40, GAP-130)', () => {
    const WITH_AUDIO = 'c1c00000-0000-4000-8000-000000000001'
    const groupIds = async (m: MockListening, topic: string, cefrLevel: string) =>
      (await m.catalog.listClips(query({ topic, cefrLevel, sort: { field: 'orderIndex', dir: 'asc' }, pageSize: 100 }))).items.map((i) => [i.clipId, i.orderIndex])

    it('đổi topic: không cần audio mới; bài xuống cuối nhóm mới, nhóm cũ đánh số lại liền mạch', async () => {
      const m = createMockListening()
      const clip = await m.import.getClip(WITH_AUDIO)
      const before = await groupIds(m, clip.topic, clip.cefrLevel)
      const target = await groupIds(m, 'Travel', clip.cefrLevel)
      const saved = await m.import.updateClip(WITH_AUDIO, { topic: ' Travel ' })
      expect(saved).toMatchObject({ topic: 'Travel', cefrLevel: clip.cefrLevel, orderIndex: target.length + 1, hasAudio: true })
      const after = await groupIds(m, clip.topic, clip.cefrLevel)
      expect(after.map(([id]) => id)).toEqual(before.map(([id]) => id).filter((id) => id !== WITH_AUDIO))
      expect(after.map(([, n]) => n)).toEqual(after.map((_, i) => i + 1))
    })

    it('đổi level: thiếu token hoặc token của level cũ → AUDIO_REGENERATION_REQUIRED; tạo audio với level mới rồi lưu được', async () => {
      const m = createMockListening()
      const clip = await m.import.getClip(WITH_AUDIO)
      expect((await failureOf(m.import.updateClip(WITH_AUDIO, { cefrLevel: 'B1' }))).failure).toEqual({ kind: 'regenerationRequired' })
      const oldLevel = await m.import.previewClipAudio(WITH_AUDIO, clip.voices, clip.lines)
      expect((await failureOf(m.import.updateClip(WITH_AUDIO, { cefrLevel: 'B1', audioToken: oldLevel.audioToken }))).failure).toEqual({ kind: 'regenerationRequired' })
      const preview = await m.import.previewClipAudio(WITH_AUDIO, clip.voices, clip.lines, 'B1')
      expect(preview.fingerprint).not.toBe(oldLevel.fingerprint)
      const saved = await m.import.updateClip(WITH_AUDIO, { cefrLevel: 'B1', audioToken: preview.audioToken })
      expect(saved).toMatchObject({ topic: clip.topic, cefrLevel: 'B1', hasAudio: true })
      expect(saved.questions.length).toBe(clip.questions.length)
    })

    it('TTS lỗi: POST …/tts trả 503 TTS_FAILED như backend (API-92), bài giữ nguyên level và audio cũ', async () => {
      const m = createMockListening()
      const clip = await m.import.updateClip(WITH_AUDIO, { title: 'Ordering TTSFAIL' })
      const { error, failure } = await failureOf(m.import.previewClipAudio(WITH_AUDIO, clip.voices, clip.lines, 'B1'))
      expect(error).toMatchObject({ status: 503, code: 'TTS_FAILED', details: { kind: 'UPSTREAM_ERROR' } })
      expect(failure).toEqual({ kind: 'ttsFailed' })
      expect(await m.import.getClip(WITH_AUDIO)).toMatchObject({ cefrLevel: clip.cefrLevel, audioUrl: clip.audioUrl })
    })

    it('TTS hết lượt trong ngày → 429 không Retry-After (ttsQuotaExhausted); bị bộ lọc chặn → 503 SAFETY_BLOCKED (ttsBlocked)', async () => {
      const m = createMockListening()
      const quota = await m.import.updateClip(WITH_AUDIO, { title: 'Ordering TTSQUOTA' })
      const q = await failureOf(m.import.previewClipAudio(WITH_AUDIO, quota.voices, quota.lines))
      expect(q.error).toMatchObject({ status: 429, code: 'TTS_RATE_LIMITED', details: { dailyQuotaExhausted: true } })
      expect(q.error.retryAfterSec ?? null).toBeNull()
      expect(q.failure).toEqual({ kind: 'ttsQuotaExhausted' })
      const blocked = await m.import.updateClip(WITH_AUDIO, { title: 'Ordering TTSBLOCK' })
      const b = await failureOf(m.import.previewClipAudio(WITH_AUDIO, blocked.voices, blocked.lines))
      expect(b.error).toMatchObject({ status: 503, code: 'TTS_FAILED', details: { kind: 'SAFETY_BLOCKED' } })
      expect(b.failure).toEqual({ kind: 'ttsBlocked' })
    })

    it('PATCH kèm baseVersion cũ → 409 CLIP_CHANGED kèm details.current, không lưu gì; đúng version thì lưu (API-93)', async () => {
      const m = createMockListening()
      const opened = await m.import.getClip(WITH_AUDIO)
      const moved = await m.import.updateClip(WITH_AUDIO, { topic: 'Work', baseVersion: opened.version! })
      expect(moved.version).not.toBe(opened.version)
      const { error, failure } = await failureOf(m.import.updateClip(WITH_AUDIO, { title: 'Từ trang cũ', baseVersion: opened.version! }))
      expect(error).toMatchObject({ status: 409, code: 'CLIP_CHANGED', details: { current: { topic: 'Work', cefrLevel: 'A1' } } })
      expect(failure).toEqual({ kind: 'clipChanged' })
      expect((await m.import.getClip(WITH_AUDIO)).title).toBe(opened.title)
      // Đọc lại khi nội dung không đổi thì version giữ nguyên
      expect((await m.import.getClip(WITH_AUDIO)).version).toBe(moved.version)
    })

    it('Admin khác chuyển bài trong lúc chờ khóa nhóm → 409 CLIP_MOVED, không lưu gì của lần này', async () => {
      let m: MockListening
      let raced = false
      m = createMockListening({
        whileMoving: async (id) => {
          if (raced) return
          raced = true
          await m.import.updateClip(id, { topic: 'Work' })
        },
      })
      const { error, failure } = await failureOf(m.import.updateClip(WITH_AUDIO, { topic: 'Travel', title: 'Không lưu' }))
      expect(error).toMatchObject({ status: 409, code: 'CLIP_MOVED' })
      expect(failure).toEqual({ kind: 'clipMoved' })
      expect(await m.import.getClip(WITH_AUDIO)).toMatchObject({ topic: 'Work', title: 'Ordering a Meal' })
    })
  })

  it('ngừng sử dụng: retired, giữ nguyên dữ liệu, sửa tiếp → CLIP_RETIRED; gọi lại không đổi', async () => {
    const m = createMockListening()
    const id = 'c1100000-0000-4000-8000-000000000002'
    const r = await m.import.retireClip(id)
    expect(r.status).toBe('retired')
    expect(r.questions.every((q) => !q.active)).toBe(true)
    expect((await m.import.retireClip(id)).retiredAt).toBe(r.retiredAt)
    expect((await failureOf(m.import.updateClip(id, { title: 'x' }))).failure).toEqual({ kind: 'clipRetired' })
    expect((await m.catalog.listClips(query({ status: 'retired' }))).items.some((i) => i.clipId === id)).toBe(true)
  })

  it('đổi thứ tự: sai danh sách → 422 CLIP_ORDER_MISMATCH; đúng → orderIndex mới', async () => {
    const m = createMockListening()
    const group = (await m.catalog.listClips(query({ topic: 'Daily Life', cefrLevel: 'A1', status: 'published', sort: { field: 'orderIndex', dir: 'asc' } }))).items
    expect(group.length).toBeGreaterThan(2)
    const ids = group.map((i) => i.clipId)
    expect((await failureOf(m.catalog.reorder('Daily Life', 'A1', ids.slice(1)))).error).toMatchObject({ status: 422, code: 'VALIDATION_FAILED', details: [{ field: 'clipIds', code: 'CLIP_ORDER_MISMATCH' }] })
    await m.catalog.reorder('Daily Life', 'A1', [...ids].reverse())
    const after = (await m.catalog.listClips(query({ topic: 'Daily Life', cefrLevel: 'A1', status: 'published', sort: { field: 'orderIndex', dir: 'asc' } }))).items
    expect(after.map((i) => i.clipId)).toEqual([...ids].reverse())
  })

  it('dải job: chỉ job đang chạy/sẵn sàng/lỗi, mới nhất trước', async () => {
    const m = createMockListening()
    const a = await ready(m, firstClips(1))
    const b = await ready(m, badColumnsCsv)
    await m.import.cancel(a.jobId)
    const jobs = await m.catalog.listJobs()
    expect(jobs.map((j) => j.jobId)).toEqual([b.jobId])
    expect(jobs[0]!.status).toBe('failed')
  })

  it('tải file mẫu trả CSV có dòng tiêu đề đúng và một bài mẫu', async () => {
    const m = createMockListening()
    const text = await m.import.downloadTemplate()
    expect(text.split(/\r?\n/)[0]).toBe(header)
    expect(text).toContain('A1-DLF-01')
  })
})
