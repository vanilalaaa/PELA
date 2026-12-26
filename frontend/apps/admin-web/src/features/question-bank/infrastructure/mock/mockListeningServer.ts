import type { Schemas } from '@pela/api-contract'
import { parseListeningCsv, validateListeningClip, mergeIssues, speakersOf, transcriptChars, type ImportIssue, type ListeningClipDraft, type ListeningRules } from '@pela/domain'
import adminData from '@pela/fixtures/mock/listening-admin.json'
import sampleCsv from '@pela/fixtures/mock/listening-import.csv?raw'
import { normalizeVi } from '@/core/format'
import type { ImportJobDto } from '../listeningMappers'
import type { ListeningRowDto } from '../pendingContracts'
import type { ImportJobListDto, ImportJobSummaryDto, ListeningOptionsDto, QuestionBankListDto } from '../writingDtos'
import { createMockStore, fingerprintOf, uuid, type MockStore, type SavedClipDto, type StorageLike, type StoredJob, type StoredJobClip } from './mockListeningStore'
import { fail, reply, sleep } from './mockHttp'
import { beepDataUri } from './wav'

/**
 * SERVER GIẢ cho Question Bank · Listening: một `fetch` mô phỏng các endpoint openapi (PR #45; mã trạng thái 202/409/422/429…,
 * body lỗi `{"error":{code,message,details}}`) để `ApiListeningImportRepository` và `ApiListeningCatalogRepository` chạy nguyên vẹn.
 * Chỗ khác server thật (`MOCK_PENDING_ENDPOINTS`): xử lý lại một bài `{clipIndex}` (không có trong thiết kế).
 */
/** Trường `sort` của bài nghe trong enum openapi (API-77); danh sách riêng của server giả, không dùng hằng của app. */
const LISTENING_LIST_SORT_FIELDS: readonly string[] = ['title', 'topic', 'cefrLevel', 'questionCount', 'durationSec', 'orderIndex', 'createdAt']

export const MOCK_PENDING_ENDPOINTS = ['POST /admin/imports/{jobId}/reprocess {clipIndex}'] as const

/**
 * Cách backend gán audio đã tạo cho từng bài sau `PATCH …/preview`. Hiện tại backend gán theo VỊ TRÍ (index): sửa bài thì audio ở lại
 * vị trí đó (thành "Cần tạo lại audio" nếu nội dung đã đổi), xóa bài ở giữa thì các bài phía sau nhận audio của bài đứng trước chúng
 * nên đều thành "Cần tạo lại audio". Đổi sang 'fingerprint' khi backend gán theo dấu vân tay nội dung (API-39).
 */
export type AudioMatch = 'position' | 'fingerprint'
export const AUDIO_MATCH: AudioMatch = 'position'

export interface MockServerOptions {
  storage?: StorageLike | null
  now?: () => number
  /** Độ trễ mỗi yêu cầu (ms). */
  latencyMs?: number
  /** Thời gian tạo audio (ms): chỉ làm chậm phản hồi của POST …/tts, server không có trạng thái "đang tạo" (API-39). */
  ttsMs?: number
  /**
   * Chạy trong lúc lưu đang chép audio (trước khi khóa job). Bản xem trước bị sửa trong lúc này (PATCH …/preview từ phiên khác)
   * thì lưu trả 409 `IMPORT_PREVIEW_CHANGED` và không lưu gì, như backend (#51). Test dùng để chen bản sửa vào đúng lúc.
   */
  whileSaving?: () => Promise<void>
  /**
   * Chạy khi PATCH bài đã lưu sắp chuyển nhóm (đổi topic hoặc level), trước khi "khóa nhóm". Bài bị chuyển nhóm ở nơi khác trong
   * lúc này thì PATCH trả 409 `CLIP_MOVED` (details null) và không lưu gì, như backend (API-40). Test dùng để chen lần chuyển vào.
   */
  whileMoving?: (clipId: string) => Promise<void>
  /**
   * Chạy trước mỗi lần đọc một bài đã lưu (GET …/clips/{clipId}). Test dùng để mô phỏng Admin khác sửa bài giữa lúc mở form và
   * lúc lưu: trang sửa đọc lại bài ngay trước khi lưu hoặc tạo audio (GAP-130), nên bản sửa chen vào đúng lần đọc đó.
   */
  beforeClipRead?: (clipId: string) => Promise<void>
  /** Chạy đầu mỗi PATCH bài đã lưu: chen bản sửa của Admin khác vào giữa lần đọc lại trước khi lưu và PATCH (API-93). */
  beforeClipPatch?: (clipId: string) => Promise<void>
  /** `false`: như server trước API-93, bài không có `version` (mặc định `true`). */
  clipVersions?: boolean
  /** Mặc định `AUDIO_MATCH`. */
  audioMatch?: AudioMatch
  /** Job chuyển queued → processing → preview_ready theo từng mốc này (ms). */
  jobQueuedMs?: number
  jobProcessingMs?: number
  store?: MockStore
}

const rules = (): ListeningRules => ({ maxTranscriptChars: adminData.limits.maxTranscriptChars, maxSpeakers: adminData.limits.maxSpeakers, voices: adminData.voices })

export function createMockListeningServer(options: MockServerOptions = {}) {
  const now = options.now ?? Date.now
  const store = options.store ?? createMockStore({ storage: options.storage ?? null, now })
  const latency = options.latencyMs ?? 0
  const ttsMs = options.ttsMs ?? 0
  const whileSaving = options.whileSaving
  const whileMoving = options.whileMoving
  const beforeClipRead = options.beforeClipRead
  const beforeClipPatch = options.beforeClipPatch
  const clipVersions = options.clipVersions ?? true
  const audioMatch = options.audioMatch ?? AUDIO_MATCH
  const queuedMs = options.jobQueuedMs ?? 0
  const processingMs = options.jobProcessingMs ?? 0
  const d = () => store.data

  const jobStatus = (j: StoredJob): ImportJobDto['status'] => {
    if (j.final) return j.final
    const age = now() - j.createdAtMs
    if (age < queuedMs) return 'queued'
    if (age < queuedMs + processingMs) return 'processing'
    return j.failure ? 'failed' : 'preview_ready'
  }

  const issuesOf = (j: StoredJob): ImportIssue[] => {
    const all: ImportIssue[] = [...j.parseIssues]
    j.clips.forEach((c, i) => all.push(...validateListeningClip(c.draft, rules(), i)))
    return mergeIssues(all)
  }

  const audioDto = (c: StoredJobClip): NonNullable<ImportJobDto['clips'][number]['audio']> | null => {
    if (!c.audio || c.audio.state !== 'ready') return null
    // Bài có mã trong `audioUrlMissingCodes` mô phỏng audio khớp nhưng server không ký được URL (API-39): vẫn là "Đã có audio".
    const noUrl = adminData.audioUrlMissingCodes.some((m) => c.draft.clipCode.includes(m))
    return { fingerprint: c.audio.fingerprint, durationSec: c.audio.durationSec, ttsModel: c.audio.ttsModel, format: 'wav', current: c.audio.fingerprint === fingerprintOf(c.draft), audioUrl: noUrl ? null : c.audio.audioUrl }
  }
  /** `missing` | `ready` | `out_of_date` (API-39): dấu vân tay gồm lời thoại, giọng và cấp (AS-16). */
  const audioStatusOf = (c: StoredJobClip): ImportJobDto['clips'][number]['audioStatus'] => {
    const a = audioDto(c)
    if (!a) return 'missing'
    return a.current ? 'ready' : 'out_of_date'
  }

  const jobDto = (j: StoredJob): ImportJobDto => {
    const status = jobStatus(j)
    const ready = status === 'preview_ready' || status === 'saved' || status === 'cancelled'
    return {
      jobId: j.jobId,
      kind: 'listening_csv',
      status,
      attempts: j.attempts,
      error: status === 'failed' ? j.failure : null,
      createdAt: new Date(j.createdAtMs).toISOString(),
      finishedAt: j.finishedAtMs ? new Date(j.finishedAtMs).toISOString() : null,
      clips: ready
        ? j.clips.map((c) => ({
            clip: toDraftDto(c.draft),
            audioStatus: audioStatusOf(c),
            audio: audioDto(c),
            savedClipId: c.savedClipId,
          }))
        : [],
      warnings: ready && status !== 'cancelled' ? issuesOf(j).map((i) => ({ clipIndex: i.clipIndex, row: i.row, column: i.column, code: i.code, message: i.code })) : status === 'failed' && j.failure ? [{ clipIndex: null, row: 1, column: null, code: j.failure, message: j.failure }] : [],
    }
  }

  const getJob = (id: string) => d().jobs[id]
  const notFound = (code: string) => fail(404, code, code)

  /**
   * Như `ClipVersion` của backend (API-93): băm nội dung Admin sửa được, không tính `orderIndex` và URL audio. Dùng djb2 cho gọn,
   * chỉ cần đổi khi nội dung đổi.
   */
  const versionOf = (c: SavedClipDto): string => {
    const text = JSON.stringify([c.title, c.topic, c.cefrLevel, c.status, c.audioFingerprint ?? null, Object.entries(c.voices).sort(), c.lines, c.questions])
    let h = 5381
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
    return `v${(h >>> 0).toString(16)}`
  }
  const withVersion = (c: SavedClipDto): SavedClipDto => (clipVersions ? { ...c, version: versionOf(c) } : c)
  const savedDto = (id: string): SavedClipDto | undefined => d().saved[id]?.dto
  /** 409 `CLIP_CHANGED` khi bài đã khác `baseVersion` (API-93); không gửi `baseVersion` thì không so. */
  const changedSince = (c: SavedClipDto, baseVersion: string | undefined) =>
    baseVersion && baseVersion !== versionOf(c) ? fail(409, 'CLIP_CHANGED', 'CLIP_CHANGED', { current: { topic: c.topic, cefrLevel: c.cefrLevel, orderIndex: c.orderIndex } }) : null

  async function route(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/^.*\/v1/, '')
    const method = req.method.toUpperCase()
    let m: RegExpMatchArray | null

    if (method === 'GET' && path === '/admin/imports/templates/listening') return reply(200, templateCsv())

    if (method === 'POST' && path === '/admin/imports') return upload(req)

    if ((m = path.match(/^\/admin\/imports\/([^/]+)$/)) && method === 'GET') {
      const j = getJob(m[1]!)
      return j ? reply(200, jobDto(j)) : notFound('IMPORT_NOT_FOUND')
    }
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/preview$/)) && method === 'PATCH') return patchPreview(m[1]!, (await req.json()) as { clips?: Schemas['ListeningClipDraft'][] })
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/clips\/(\d+)\/tts$/)) && method === 'POST') return generateTts(m[1]!, Number(m[2]))
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/save$/)) && method === 'POST') return await saveJob(m[1]!)
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/reprocess$/)) && method === 'POST') return reprocess(m[1]!, (await req.json().catch(() => ({}))) as { clipIndex?: number | null })
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/cancel$/)) && method === 'POST') return cancelJob(m[1]!)

    // Trước route `/admin/listening/clips/{clipId}` để `order` không bị hiểu là một id.
    if (method === 'PATCH' && path === '/admin/listening/clips/order') return reorder((await req.json().catch(() => ({}))) as { topic?: string; cefrLevel?: string; clipIds?: string[] })
    if ((m = path.match(/^\/admin\/listening\/clips\/([^/]+)$/))) {
      if (method === 'GET') {
        await beforeClipRead?.(m[1]!)
        const c = savedDto(m[1]!)
        return c ? reply(200, withVersion(c)) : notFound('CLIP_NOT_FOUND')
      }
      if (method === 'PATCH') {
        const patch = (await req.json()) as ClipPatch
        await beforeClipPatch?.(m[1]!)
        return patchClip(m[1]!, patch)
      }
    }
    if ((m = path.match(/^\/admin\/listening\/clips\/([^/]+)\/tts$/)) && method === 'POST') return clipTts(m[1]!, (await req.json()) as { cefrLevel?: string; voices: Record<string, string>; lines: Schemas['ListeningLineDraft'][] })
    if ((m = path.match(/^\/admin\/listening\/clips\/([^/]+)\/retire$/)) && method === 'POST') return retire(m[1]!)

    if (method === 'GET' && path === '/admin/question-bank') return listQuestionBank(url.searchParams)
    if (method === 'GET' && path === '/admin/listening/options') return listeningOptions()
    if (method === 'GET' && path === '/admin/imports') return listJobs(url.searchParams)

    return fail(404, 'NOT_FOUND', `${method} ${path}`)
  }

  function templateCsv(): string {
    // Dòng tiêu đề + clip đầu tiên của CSV mẫu (đến trước clip_code kế tiếp).
    const lines = sampleCsv.replace(/^﻿/, '').split(/\r?\n/)
    const first = lines[1]?.split(',')[0]
    const out = [lines[0]!]
    for (const l of lines.slice(1)) {
      if (!l) continue
      if (l.split(',')[0] !== first) break
      out.push(l)
    }
    return out.join('\r\n') + '\r\n'
  }

  async function upload(req: Request): Promise<Response> {
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof Blob)) return fail(422, 'FILE_EMPTY', 'FILE_EMPTY')
    const name = (file as File).name ?? ''
    if (form.get('kind') !== 'listening_csv') return fail(422, 'UNSUPPORTED_IMPORT_KIND', 'UNSUPPORTED_IMPORT_KIND')
    if (!name.toLowerCase().endsWith('.csv')) return fail(422, 'UNSUPPORTED_FILE_TYPE', 'UNSUPPORTED_FILE_TYPE')
    if (file.size === 0) return fail(422, 'FILE_EMPTY', 'FILE_EMPTY')
    if (file.size > adminData.limits.maxCsvBytes) return fail(422, 'FILE_TOO_LARGE', 'FILE_TOO_LARGE', { maxBytes: adminData.limits.maxCsvBytes, bytes: file.size })

    return reply(202, queuedBody(createJob(await file.text())))
  }

  /** Tạo job từ nội dung CSV (cả đường HTTP lẫn trợ giúp cho test). */
  function createJob(text: string): StoredJob {
    const parsed = parseListeningCsv(text)
    d().seq += 1
    const fatal = parsed.issues.find((i) => i.code === 'WRONG_COLUMNS' || i.code === 'NO_CLIPS')
    const job: StoredJob = {
      jobId: uuid('job', d().seq),
      createdAtMs: now(),
      failure: fatal?.code ?? null,
      final: null,
      finishedAtMs: null,
      attempts: 0,
      clips: fatal ? [] : parsed.clips.map((draft) => ({ draft, audio: null, savedClipId: null })),
      parseIssues: fatal ? [] : parsed.issues,
    }
    d().jobs[job.jobId] = job
    store.save()
    return job
  }

  const queuedBody = (job: StoredJob) => ({ ...jobDto(job), status: 'queued', clips: [], warnings: [] })

  function editable(j: StoredJob | undefined): Response | null {
    if (!j) return notFound('IMPORT_NOT_FOUND')
    if (jobStatus(j) !== 'preview_ready') return fail(409, 'IMPORT_NOT_EDITABLE', 'IMPORT_NOT_EDITABLE')
    return null
  }

  function patchPreview(id: string, body: { clips?: Schemas['ListeningClipDraft'][] }): Response {
    const j = getJob(id)
    const blocked = editable(j)
    if (blocked) return blocked
    const incoming = body.clips ?? []
    if (incoming.length === 0) return fail(422, 'NO_CLIPS', 'NO_CLIPS')
    // Gán lại audio cho từng bài theo `AUDIO_MATCH` (xem chú thích ở đó): phản hồi luôn mang trạng thái audio từng bài của server.
    const old = j!.clips
    j!.clips = incoming.map((dto, i) => {
      const draft = fromDraftDto(dto)
      if (audioMatch === 'position') return { draft, audio: old[i]?.audio ?? null, savedClipId: null }
      const fingerprint = fingerprintOf(draft)
      return { draft, audio: old.find((c) => c.audio?.state === 'ready' && c.audio.fingerprint === fingerprint)?.audio ?? null, savedClipId: null }
    })
    store.save()
    return reply(200, jobDto(j!))
  }

  /**
   * Lỗi TTS như backend (API-92), chọn theo mã trong mã bài/tiêu đề: TTS429 → 429 TTS_RATE_LIMITED (chờ 60 giây), TTSQUOTA → 429 hết
   * lượt trong ngày (không có Retry-After), TTSBLOCK → 503 TTS_FAILED SAFETY_BLOCKED, TTSFAIL → 503 TTS_FAILED UPSTREAM_ERROR.
   */
  function ttsFailure(text: string): Response | null {
    const has = (codes: readonly string[]) => codes.some((c) => text.includes(c))
    if (has(adminData.ttsQuotaCodes)) return fail(429, 'TTS_RATE_LIMITED', 'TTS_RATE_LIMITED', { kind: 'RATE_LIMITED', dailyQuotaExhausted: true })
    if (has(adminData.ttsRateLimitCodes)) return fail(429, 'TTS_RATE_LIMITED', 'TTS_RATE_LIMITED', { kind: 'RATE_LIMITED', dailyQuotaExhausted: false, retryAfterSeconds: 60 }, { 'Retry-After': '60' })
    if (has(adminData.ttsBlockedCodes)) return fail(503, 'TTS_FAILED', 'TTS_FAILED', { kind: 'SAFETY_BLOCKED' })
    if (has(adminData.ttsFailCodes)) return fail(503, 'TTS_FAILED', 'TTS_FAILED', { kind: 'UPSTREAM_ERROR' })
    return null
  }

  async function generateTts(id: string, clipIndex: number): Promise<Response> {
    const j = getJob(id)
    const blocked = editable(j)
    if (blocked) return blocked
    const clip = j!.clips[clipIndex]
    if (!clip) return notFound('CLIP_NOT_FOUND')
    const missing = speakersOf(clip.draft).find((s) => !(clip.draft.voices[s] ?? '').trim())
    if (missing) return fail(422, 'VOICE_REQUIRED', 'VOICE_REQUIRED', { speaker: missing })
    const issues = validateListeningClip(clip.draft, rules(), clipIndex)
    if (issues.length > 0) return fail(422, 'LISTENING_CLIP_INVALID', 'LISTENING_CLIP_INVALID', { issues })
    const code = clip.draft.clipCode
    const ttsError = ttsFailure(code)
    if (ttsError?.status === 429) return ttsError

    const fingerprint = fingerprintOf(clip.draft)
    const prevAudio = clip.audio
    // Đồng bộ như backend: không có trạng thái "đang tạo" ở server, chỉ trễ phản hồi.
    await sleep(ttsMs)
    // Ghi vào bài hiện đang ở vị trí đó (PATCH trong lúc chờ có thể đã dựng lại danh sách bài).
    const target = j!.clips[clipIndex] ?? clip
    if (ttsError) {
      target.audio = prevAudio ? { ...prevAudio, state: 'failed', error: 'TTS_FAILED' } : { fingerprint: '', durationSec: 0, audioUrl: '', ttsModel: adminData.ttsModel, state: 'failed', error: 'TTS_FAILED' }
      store.save()
      return ttsError
    }
    const durationSec = Math.max(2, Math.ceil(transcriptChars(clip.draft) / 14))
    const audioUrl = beepDataUri()
    target.audio = { fingerprint, durationSec, audioUrl, ttsModel: adminData.ttsModel, state: 'ready', error: null }
    j!.attempts += 1
    store.save()
    return reply(200, { clipIndex, audioUrl, durationSec, fingerprint, attempts: j!.attempts })
  }

  async function saveJob(id: string): Promise<Response> {
    const j = getJob(id)
    const blocked = editable(j)
    if (blocked) return blocked
    const issues = issuesOf(j!)
    if (issues.length > 0) return fail(422, 'IMPORT_HAS_ERRORS', 'IMPORT_HAS_ERRORS', { issues })
    const stale = j!.clips.flatMap((c, i) => (c.audio?.state === 'ready' && c.audio.fingerprint === fingerprintOf(c.draft) ? [] : [i]))
    if (stale.length > 0) return fail(409, 'AUDIO_OUT_OF_DATE', 'AUDIO_OUT_OF_DATE', { clipIndexes: stale })
    // Chép audio rồi khóa job và so lại bản xem trước: bị sửa ở phiên khác trong lúc chép thì không lưu gì (#51).
    if (whileSaving) {
      const before = JSON.stringify(j!.clips)
      await whileSaving()
      const again = editable(getJob(id))
      if (again) return again
      if (JSON.stringify(getJob(id)!.clips) !== before) {
        return fail(409, 'IMPORT_PREVIEW_CHANGED', 'The preview was edited while this request was running; reload it and try again')
      }
    }
    // Một giao dịch: mọi kiểm tra đã qua nên mới tạo bài.
    const ids: string[] = []
    for (const c of j!.clips) {
      d().seq += 1
      const clipId = uuid('clip', d().seq)
      const order = Math.max(0, ...Object.values(d().saved).filter((s) => s.dto.topic === c.draft.topic && s.dto.cefrLevel === c.draft.cefrLevel).map((s) => s.dto.orderIndex)) + 1
      d().saved[clipId] = {
        createdAtMs: now(),
        dto: {
          clipId,
          title: c.draft.title,
          topic: c.draft.topic,
          cefrLevel: c.draft.cefrLevel as SavedClipDto['cefrLevel'],
          orderIndex: order,
          status: 'published',
          durationSec: c.audio!.durationSec,
          ttsModel: c.audio!.ttsModel,
          voices: { ...c.draft.voices },
          lines: c.draft.lines.map((l) => ({ row: null, speaker: l.speaker, en: l.en, vi: l.vi })),
          questions: c.draft.questions.map((q, qi) => ({
            questionId: uuid('question', d().seq * 100 + qi),
            type: q.type as 'choose_heard',
            text: q.text,
            options: q.options,
            answer: q.answer as 'A',
            explanation: q.explanation,
            evidenceLine: q.evidenceLine ?? null,
            status: 'active',
          })),
          audioUrl: c.audio!.audioUrl,
          audioFingerprint: c.audio!.fingerprint,
          retiredAt: null,
        },
      }
      c.savedClipId = clipId
      ids.push(clipId)
    }
    j!.final = 'saved'
    j!.finishedAtMs = now()
    store.save()
    return reply(200, { jobId: j!.jobId, clipIds: ids })
  }

  function reprocess(id: string, body: { clipIndex?: number | null }): Response {
    const j = getJob(id)
    if (!j) return notFound('IMPORT_NOT_FOUND')
    const status = jobStatus(j)
    if (status !== 'preview_ready' && status !== 'failed') return fail(409, 'IMPORT_NOT_REPROCESSABLE', 'IMPORT_NOT_REPROCESSABLE', { status })
    if (typeof body.clipIndex === 'number' && !j.clips[body.clipIndex]) return notFound('CLIP_NOT_FOUND')
    // Xử lý lại = kiểm lại theo luật hiện hành; xóa lỗi đọc CSV của mục tương ứng (hoặc mọi mục khi xử lý lại cả job).
    j.parseIssues = j.parseIssues.filter((i) => (typeof body.clipIndex === 'number' ? i.clipIndex !== body.clipIndex : false))
    j.attempts += 1
    store.save()
    return reply(200, { jobId: j.jobId, kind: 'listening_csv', status: jobStatus(j), attempts: j.attempts, finishedAt: null })
  }

  function cancelJob(id: string): Response {
    const j = getJob(id)
    if (!j) return notFound('IMPORT_NOT_FOUND')
    const status = jobStatus(j)
    if (status === 'saved' || status === 'cancelled') return fail(409, 'IMPORT_NOT_CANCELLABLE', 'IMPORT_NOT_CANCELLABLE', { status })
    j.final = 'cancelled'
    j.finishedAtMs = now()
    // Bản xem trước và audio nháp bị xóa.
    j.clips.forEach((c) => (c.audio = null))
    store.save()
    return reply(200, { jobId: j.jobId, kind: 'listening_csv', status: 'cancelled', attempts: j.attempts, finishedAt: new Date(j.finishedAtMs).toISOString() })
  }

  interface ClipPatch {
    title?: string
    topic?: string
    cefrLevel?: string
    voices?: Record<string, string>
    lines?: Schemas['ListeningLineDraft'][]
    questions?: { questionId: string; text?: string; options?: string[]; answer?: string; explanation?: string; evidenceLine?: number | null }[]
    audioToken?: string
    baseVersion?: string
  }

  const savedFingerprint = (c: SavedClipDto) => fingerprintOf({ cefrLevel: c.cefrLevel, voices: c.voices, lines: c.lines.map((l) => ({ row: null, speaker: l.speaker ?? '', en: l.en ?? '', vi: l.vi ?? '' })) })
  const hasAudio = (c: SavedClipDto) => !!c.audioUrl && !c.audioUrl.startsWith('pending://') && Object.keys(c.voices).length > 0

  /** Bài đang phát hành và đã ngừng của một nhóm (topic + level), theo `orderIndex`. */
  const groupOf = (topic: string, cefrLevel: string) =>
    Object.values(d().saved)
      .filter((s) => s.dto.topic === topic && s.dto.cefrLevel === cefrLevel)
      .sort((a, b) => a.dto.orderIndex - b.dto.orderIndex)

  /**
   * Như `JdbcListeningClipAdapter.move`: bài xuống cuối nhóm mới (max `orderIndex` + 1, kể cả bài đã ngừng), nhóm cũ đánh số
   * lại 1..n liền mạch; câu hỏi đi theo bài.
   */
  function moveClip(stored: { dto: SavedClipDto }, topic: string, cefrLevel: string) {
    const from = { topic: stored.dto.topic, cefrLevel: stored.dto.cefrLevel }
    stored.dto.orderIndex = Math.max(0, ...groupOf(topic, cefrLevel).map((s) => s.dto.orderIndex)) + 1
    stored.dto.topic = topic
    stored.dto.cefrLevel = cefrLevel as SavedClipDto['cefrLevel']
    groupOf(from.topic, from.cefrLevel).forEach((s, i) => (s.dto.orderIndex = i + 1))
  }

  async function patchClip(id: string, patch: ClipPatch): Promise<Response> {
    const stored = d().saved[id]
    if (!stored) return notFound('CLIP_NOT_FOUND')
    const c = stored.dto
    if (c.status === 'retired') return fail(409, 'CLIP_RETIRED', 'CLIP_RETIRED')
    const stale = changedSince(c, patch.baseVersion)
    if (stale) return stale
    const next: SavedClipDto = structuredClone(c)
    if (patch.title !== undefined) next.title = patch.title
    if (patch.topic != null) next.topic = patch.topic.trim()
    if (patch.cefrLevel != null) next.cefrLevel = patch.cefrLevel.trim().toUpperCase() as SavedClipDto['cefrLevel']
    if (patch.voices) next.voices = { ...patch.voices }
    if (patch.lines) next.lines = patch.lines.map((l) => ({ row: null, speaker: l.speaker ?? '', en: l.en ?? '', vi: l.vi ?? '' }))
    for (const q of patch.questions ?? []) {
      const target = next.questions.find((x) => x.questionId === q.questionId)
      if (!target) return fail(422, 'QUESTION_NOT_IN_CLIP', 'QUESTION_NOT_IN_CLIP')
      if (q.text !== undefined) target.text = q.text
      if (q.options) target.options = q.options
      if (q.answer) target.answer = q.answer as 'A'
      if (q.explanation !== undefined) target.explanation = q.explanation
      target.evidenceLine = q.evidenceLine ?? null
    }
    const draft: ListeningClipDraft = {
      clipCode: id,
      row: null,
      title: next.title,
      topic: next.topic,
      cefrLevel: next.cefrLevel,
      voices: next.voices,
      lines: next.lines.map((l) => ({ row: null, speaker: l.speaker ?? '', en: l.en ?? '', vi: l.vi ?? '' })),
      questions: next.questions.map((q) => ({ row: null, type: q.type ?? '', text: q.text ?? '', options: q.options ?? [], answer: q.answer ?? '', explanation: q.explanation ?? '', evidenceLine: q.evidenceLine ?? null })),
    }
    const issues = validateListeningClip(draft, rules(), 0)
    if (issues.length > 0) return fail(422, 'LISTENING_CLIP_INVALID', 'LISTENING_CLIP_INVALID', { issues })

    const newFingerprint = savedFingerprint(next)
    const audioChanged = !hasAudio(c) || newFingerprint !== c.audioFingerprint
    if (audioChanged) {
      const token = patch.audioToken ? d().tokens[patch.audioToken] : undefined
      if (!token || token.fingerprint !== newFingerprint) return fail(409, 'AUDIO_REGENERATION_REQUIRED', 'AUDIO_REGENERATION_REQUIRED', { fingerprint: newFingerprint })
      next.audioUrl = token.audioUrl
      next.durationSec = token.durationSec
      next.audioFingerprint = token.fingerprint
      next.ttsModel = adminData.ttsModel
    }
    if (next.topic !== c.topic || next.cefrLevel !== c.cefrLevel) {
      const source = `${c.topic}\u001f${c.cefrLevel}`
      await whileMoving?.(id)
      const current = d().saved[id]!.dto
      // So lại sau khi khóa như backend: có `baseVersion` thì báo CLIP_CHANGED, không thì CLIP_MOVED. Không lưu gì.
      const changed = changedSince(current, patch.baseVersion)
      if (changed) return changed
      if (`${current.topic}\u001f${current.cefrLevel}` !== source) return fail(409, 'CLIP_MOVED', 'CLIP_MOVED', null)
      const { topic, cefrLevel } = next
      stored.dto = { ...next, topic: c.topic, cefrLevel: c.cefrLevel, orderIndex: c.orderIndex }
      moveClip(stored, topic, cefrLevel)
    } else {
      stored.dto = next
    }
    store.save()
    return reply(200, withVersion(stored.dto))
  }

  async function clipTts(id: string, body: { cefrLevel?: string; voices: Record<string, string>; lines: Schemas['ListeningLineDraft'][] }): Promise<Response> {
    const stored = d().saved[id]
    if (!stored) return notFound('CLIP_NOT_FOUND')
    const lines = body.lines.map((l) => ({ row: null, speaker: l.speaker ?? '', en: l.en ?? '', vi: l.vi ?? '' }))
    const speakers = speakersOf({ lines })
    const missing = speakers.find((s) => !(body.voices[s] ?? '').trim())
    if (missing) return fail(422, 'VOICE_REQUIRED', 'VOICE_REQUIRED', { speaker: missing })
    // Cấp mới khi đang đổi cấp; bỏ trống = cấp hiện tại (giọng đọc theo cấp, AS-16).
    const cefrLevel = body.cefrLevel ? body.cefrLevel.trim().toUpperCase() : stored.dto.cefrLevel
    const draft = { cefrLevel, voices: body.voices, lines }
    const issues = validateListeningClip({ clipCode: id, row: null, title: stored.dto.title, topic: stored.dto.topic, cefrLevel, voices: body.voices, lines, questions: [] }, rules(), 0).filter((i) => i.code !== 'NO_QUESTIONS')
    if (issues.length > 0) return fail(422, 'LISTENING_CLIP_INVALID', 'LISTENING_CLIP_INVALID', { issues })
    const ttsError = ttsFailure(stored.dto.title)
    if (ttsError?.status === 429) return ttsError
    await sleep(ttsMs)
    if (ttsError) return ttsError
    const fingerprint = fingerprintOf(draft)
    const durationSec = Math.max(2, Math.ceil(transcriptChars({ lines }) / 14))
    const audioToken = `tok-${fingerprint}`
    d().tokens[audioToken] = { audioUrl: beepDataUri(), durationSec, fingerprint }
    store.save()
    return reply(200, { audioToken, fingerprint, audioUrl: beepDataUri(), durationSec })
  }

  function retire(id: string): Response {
    const stored = d().saved[id]
    if (!stored) return notFound('CLIP_NOT_FOUND')
    if (stored.dto.status !== 'retired') {
      stored.dto.status = 'retired'
      stored.dto.retiredAt = new Date(now()).toISOString()
      stored.dto.questions.forEach((q) => (q.status = 'retired'))
      store.save()
    }
    return reply(200, withVersion(stored.dto))
  }

  function listQuestionBank(q: URLSearchParams): Response {
    if (q.get('skill') !== 'listening') return fail(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED', [{ field: 'skill', code: 'INVALID' }])
    const needle = normalizeVi(q.get('q') ?? '')
    // openapi: `active | retired`; kho giả lưu `published | retired`.
    const status = q.get('status') === 'active' ? 'published' : q.get('status')
    let rows = Object.values(d().saved).filter((s) => {
      const c = s.dto
      if (needle && !normalizeVi(c.title).includes(needle)) return false
      if (q.get('topic') && c.topic !== q.get('topic')) return false
      if (q.get('cefrLevel') && c.cefrLevel !== q.get('cefrLevel')) return false
      if (status && c.status !== status) return false
      return true
    })
    // openapi: `taskType` chỉ dùng với skill=writing; trường sắp xếp của Writing hoặc trường lạ → 422. Mặc định mới nhất trước.
    if (q.get('taskType') !== null) return fail(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED', [{ field: 'taskType', code: 'INVALID' }])
    const rawSort = q.get('sort') ?? 'createdAt:desc'
    if (!/^[A-Za-z]+:(asc|desc)$/.test(rawSort) || !LISTENING_LIST_SORT_FIELDS.includes(rawSort.split(':')[0]!)) return fail(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED', [{ field: 'sort', code: 'INVALID' }])
    const [field, dir] = rawSort.split(':')
    const sign = dir === 'asc' ? 1 : -1
    const key = (s: (typeof rows)[number]): string | number => {
      switch (field) {
        case 'title': return s.dto.title.toLowerCase()
        case 'topic': return s.dto.topic
        case 'cefrLevel': return s.dto.cefrLevel
        case 'orderIndex': return s.dto.orderIndex
        case 'questionCount': return s.dto.questions.length
        case 'durationSec': return s.dto.durationSec ?? 0
        default: return s.createdAtMs
      }
    }
    rows = [...rows].sort((a, b) => {
      const x = key(a)
      const y = key(b)
      return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi'))
    })
    const page = Number(q.get('page') ?? 1)
    const limit = Number(q.get('limit') ?? 20)
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return fail(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED', [{ field: 'limit', code: 'INVALID' }])
    const items: ListeningRowDto[] = rows.slice((page - 1) * limit, page * limit).map((s) => ({
      itemId: s.dto.clipId,
      skill: 'listening',
      title: s.dto.title,
      taskType: null,
      minWords: null,
      maxWords: null,
      topic: s.dto.topic,
      cefrLevel: s.dto.cefrLevel,
      status: s.dto.status === 'published' ? 'active' : 'retired',
      questionCount: s.dto.questions.length,
      createdAt: new Date(s.createdAtMs).toISOString(),
      retiredAt: s.dto.retiredAt ?? null,
      // API-77
      durationSec: s.dto.durationSec ?? null,
      orderIndex: s.dto.orderIndex,
      audioStatus: hasAudio(s.dto) ? 'ready' : 'missing',
    }))
    const body: QuestionBankListDto = { items, page, limit, total: rows.length }
    return reply(200, body)
  }

  /** `GET /admin/listening/options` (API-30). */
  function listeningOptions(): Response {
    const body: ListeningOptionsDto = { voices: [...adminData.voices], topics: [...adminData.topics], limits: { ...adminData.limits, maxFileBytes: 5 * 1024 * 1024 } }
    return reply(200, body)
  }

  /** `GET /admin/imports` (API-31): job Listening của server giả, lọc `kind`, `status` (phân tách bằng dấu phẩy). */
  function listJobs(q: URLSearchParams): Response {
    const kind = q.get('kind')
    const statuses = (q.get('status') ?? '').split(',').filter(Boolean)
    const rows = kind && kind !== 'listening_csv' ? [] : Object.values(d().jobs).filter((j) => statuses.length === 0 || statuses.includes(jobStatus(j)))
    const sorted = [...rows].sort((a, b) => b.createdAtMs - a.createdAtMs)
    const page = Number(q.get('page') ?? 1)
    const limit = Number(q.get('limit') ?? 20)
    const summary = (j: StoredJob): ImportJobSummaryDto => {
      const st = jobStatus(j)
      return { jobId: j.jobId, kind: 'listening_csv', status: st, attempts: j.attempts, error: st === 'failed' ? j.failure : null, fileName: null, itemCount: st === 'preview_ready' || st === 'saved' ? j.clips.length : 0, createdAt: new Date(j.createdAtMs).toISOString(), finishedAt: j.finishedAtMs ? new Date(j.finishedAtMs).toISOString() : null }
    }
    const body: ImportJobListDto = { items: sorted.slice((page - 1) * limit, page * limit).map(summary), page, limit, total: sorted.length }
    return reply(200, body)
  }

  /** `PATCH /admin/listening/clips/order` (API-26): đúng tập bài đang phát hành của nhóm, theo thứ tự mới. */
  function reorder(body: { topic?: string; cefrLevel?: string; clipIds?: string[] }): Response {
    const ids = Array.isArray(body.clipIds) ? body.clipIds : []
    const group = Object.values(d().saved).filter((s) => s.dto.topic === body.topic && s.dto.cefrLevel === body.cefrLevel && s.dto.status === 'published')
    const same = ids.length === group.length && group.every((s) => ids.includes(s.dto.clipId)) && new Set(ids).size === ids.length
    if (!same) return fail(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED', [{ field: 'clipIds', code: 'CLIP_ORDER_MISMATCH' }])
    ids.forEach((id, i) => {
      d().saved[id]!.dto.orderIndex = i + 1
    })
    store.save()
    return reply(200, { topic: body.topic, cefrLevel: body.cefrLevel, clipIds: ids })
  }

  const fetchImpl = async (input: Request): Promise<Response> => {
    await sleep(latency)
    return route(input)
  }

  return {
    fetch: fetchImpl,
    store,
    /** Cho catalog giả (danh sách giọng/giới hạn, dải job, đổi thứ tự): đọc/ghi trực tiếp kho. */
    internals: { rules, jobDto, jobStatus, savedDto, createJob },
  }
}

export type MockListeningServer = ReturnType<typeof createMockListeningServer>

function toDraftDto(draft: ListeningClipDraft): Schemas['ListeningClipDraft'] {
  return {
    clipCode: draft.clipCode,
    row: draft.row,
    title: draft.title,
    topic: draft.topic,
    cefrLevel: draft.cefrLevel,
    voices: { ...draft.voices },
    lines: draft.lines.map((l) => ({ row: l.row, speaker: l.speaker, en: l.en, vi: l.vi })),
    questions: draft.questions.map((q) => ({ row: q.row, type: q.type, text: q.text, options: [...q.options], answer: q.answer, explanation: q.explanation, evidenceLine: q.evidenceLine ?? null })),
  }
}

function fromDraftDto(dto: Schemas['ListeningClipDraft']): ListeningClipDraft {
  return {
    clipCode: dto.clipCode ?? '',
    row: dto.row ?? null,
    title: dto.title ?? '',
    topic: dto.topic ?? '',
    cefrLevel: dto.cefrLevel ?? '',
    voices: { ...(dto.voices ?? {}) },
    lines: (dto.lines ?? []).map((l) => ({ row: l.row ?? null, speaker: l.speaker ?? '', en: l.en ?? '', vi: l.vi ?? '' })),
    questions: (dto.questions ?? []).map((q) => ({ row: q.row ?? null, type: q.type ?? '', text: q.text ?? '', options: [...(q.options ?? [])], answer: q.answer ?? '', explanation: q.explanation ?? '', evidenceLine: q.evidenceLine ?? null })),
  }
}
