import { validateWritingItems, type WritingItemDraft, type WritingRules } from '@pela/domain'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import { normalizeVi } from '@/core/format'
import { isWritingImportFileName } from '../../application/importFileTypes'
import type {
  CreateWritingPromptBodyDto,
  CreateWritingPromptResultDto,
  ImportJobListDto,
  ImportJobSummaryDto,
  ListeningOptionsDto,
  QuestionBankItemDetailDto,
  QuestionBankListDto,
  QuestionBankRowDto,
  SaveImportResultDto,
  UpdateQuestionBankItemBodyDto,
  WritingImportJobDto,
  WritingItemDto,
  WritingWarningDto,
} from '../writingDtos'
import { fail, reply, sleep } from './mockHttp'
import { MOCK_ADMIN_ID, type MockUploadRegistry } from './mockFileUploader'
import { aiNoteFor, extractItems, similarity } from './mockWritingExtract'
import { createMockWritingStore, writingUuid, type MockWritingStore, type StoredItem, type StoredPrompt, type StoredWritingJob } from './mockWritingStore'
import type { StorageLike } from './mockListeningStore'

/**
 * SERVER GIẢ cho Question Bank · Writing: một `fetch` mô phỏng các endpoint openapi (PR #45) để `ApiWritingImportRepository` và
 * `ApiWritingCatalogRepository` chạy nguyên vẹn, kể cả bộ chuyển DTO → domain. Chỗ khác server thật (`MOCK_WRITING_PENDING`): lọc
 * `taskType` và `sort` của danh sách (API-77).
 *
 * Mốc mô phỏng theo tên tệp (xem `writing-admin.json`): `extractfail` → lần xử lý đầu lỗi EXTRACTION_FAILED (xử lý lại thì qua);
 * `embedfail` → lần lưu đầu 503 EMBEDDING_UNAVAILABLE; đề chứa `EMBEDFAIL` → luôn 503; `dupcheckfail` → cảnh báo cả tệp
 * DUPLICATE_CHECK_UNAVAILABLE; `previewchanged` → lần lưu đầu 409 IMPORT_PREVIEW_CHANGED; `sourcedeleted` → xử lý lại cả job 409
 * IMPORT_SOURCE_DELETED; `extractblocked` / `noprompts` / `unsupportedfile` → job lỗi EXTRACTION_BLOCKED / NO_PROMPTS /
 * UNSUPPORTED_FILE_TYPE; `aiquota` / `ailimited` → job đứng ở queued với `error` AI_QUOTA_EXHAUSTED / AI_RATE_LIMITED.
 */
/** PENDING API-77: trường `sort` server giả nhận ở `GET /admin/question-bank?skill=writing`. */
const WRITING_LIST_SORT_FIELDS: readonly string[] = ['title', 'taskType', 'topic', 'cefrLevel', 'minWords', 'createdAt']

export const MOCK_WRITING_PENDING = ['GET /admin/question-bank: taskType, sort (API-77)'] as const

export interface MockWritingServerOptions {
  storage?: StorageLike | null
  now?: () => number
  /** Độ trễ mỗi yêu cầu (ms). */
  latencyMs?: number
  /** Job chuyển queued → processing → preview_ready theo từng mốc này (ms). */
  jobQueuedMs?: number
  jobProcessingMs?: number
  store?: MockWritingStore
  uploads: MockUploadRegistry
}

const rules = (): WritingRules => ({ topics: adminData.topics })
const { markers } = adminData
const EXTRACTION_FAILED = 'EXTRACTION_FAILED'
const VOICES = ['Kore', 'Puck', 'Charon', 'Aoede']
const LISTENING_LIMITS = { maxSpeakers: 2, maxTranscriptChars: 3000, maxCsvBytes: 2 * 1024 * 1024 }

/** Thẻ đã khác kết quả trích gốc ở trường nào do Admin sửa được (duplicates và noteSource do server tính). */
const isEdited = (item: StoredItem, original: StoredItem | undefined) =>
  !!original && (['text', 'scoringNote', 'minWords', 'maxWords', 'topic', 'cefrLevel', 'questionType'] as const).some((k) => item[k] !== original[k])

const toDraft = (i: StoredItem): WritingItemDraft => ({ ...i, duplicates: i.duplicates.map((d) => ({ ...d })) })

/** Thẻ gửi lên (openapi) → bản ghi trong kho; `duplicates` do server tính lại sau. */
const fromDto = (i: WritingItemDto): StoredItem => ({
  text: (i.text ?? '').trim(),
  scoringNote: (i.scoringNote ?? '').trim(),
  noteSource: i.noteSource === 'file' ? 'file' : 'ai',
  minWords: i.minWords ?? 0,
  maxWords: i.maxWords ?? 0,
  topic: i.topic ?? '',
  cefrLevel: i.cefrLevel ?? '',
  questionType: i.questionType ?? '',
  duplicates: [],
})

const rowOf = (s: StoredPrompt): QuestionBankRowDto => ({
  itemId: s.itemId,
  skill: 'writing',
  title: s.text,
  taskType: s.questionType,
  minWords: s.minWords,
  maxWords: s.maxWords,
  topic: s.topic,
  cefrLevel: s.cefrLevel,
  status: s.status,
  questionCount: 1,
  createdAt: s.createdAt,
  retiredAt: s.retiredAt,
})

const detailOf = (s: StoredPrompt): QuestionBankItemDetailDto => ({
  itemId: s.itemId,
  skill: 'writing',
  writing: {
    questionId: s.itemId,
    text: s.text,
    taskType: s.questionType,
    topic: s.topic,
    cefrLevel: s.cefrLevel,
    minWords: s.minWords,
    maxWords: s.maxWords,
    rubricHint: s.scoringNote,
    status: s.status,
    hasEmbedding: true,
    embeddingModel: 'gemini-embedding-001',
    createdAt: s.createdAt,
    retiredAt: s.retiredAt,
  },
  listening: null,
})

/** Lỗi luật đề theo openapi: 422 VALIDATION_FAILED, `details` là mảng `[{itemIndex?, field, code}]`. */
const invalid = (details: { itemIndex?: number; field: string; code: string }[]) => fail(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED', details)

export function createMockWritingServer(options: MockWritingServerOptions) {
  const now = options.now ?? Date.now
  const store = options.store ?? createMockWritingStore({ storage: options.storage ?? null, now })
  const latency = options.latencyMs ?? 0
  const queuedMs = options.jobQueuedMs ?? 0
  const processingMs = options.jobProcessingMs ?? 0
  const d = () => store.data

  const jobStatus = (j: StoredWritingJob): WritingImportJobDto['status'] => {
    if (j.final) return j.final
    if (j.waitingAi) return 'queued'
    const age = now() - j.createdAtMs
    if (age < queuedMs) return 'queued'
    if (age < queuedMs + processingMs) return 'processing'
    return j.items.length === 0 && j.failure ? 'failed' : 'preview_ready'
  }

  /** Trùng với đề đang dùng trong kho, do server tính lại theo nội dung hiện tại của thẻ. */
  const duplicatesOf = (text: string): StoredItem['duplicates'] =>
    Object.values(d().saved)
      .filter((s) => s.dto.status === 'active')
      .map((s) => ({ itemId: s.dto.itemId, similarity: Math.round(similarity(text, s.dto.text) * 100) / 100 }))
      .filter((x) => x.similarity >= adminData.duplicateThreshold)
      .sort((a, b) => b.similarity - a.similarity)

  const withDuplicates = (item: StoredItem): StoredItem => ({ ...item, duplicates: duplicatesOf(item.text) })

  /** Cảnh báo của job (openapi `warnings`): lỗi luật theo thẻ, trùng trong tệp, cảnh báo cả tệp. */
  function warningsOf(j: StoredWritingJob): WritingWarningDto[] {
    const out: WritingWarningDto[] = validateWritingItems(j.items.map(toDraft), rules()).map((i) => ({ itemIndex: i.itemIndex, field: i.field, code: i.code, message: i.code }))
    // Như backend: thẻ chưa có embedding thì không so được; cảnh báo cả tệp chỉ hết khi mọi thẻ đã kiểm.
    const checked = (text: string) => !j.checkedTexts || j.checkedTexts.includes(text)
    if (!j.items.every((item) => checked(item.text))) {
      out.push({ itemIndex: null, field: 'text', code: 'DUPLICATE_CHECK_UNAVAILABLE', message: 'Duplicate check is unavailable; recheck each prompt later' })
    }
    j.items.forEach((a, i) =>
      j.items.forEach((b, k) => {
        if (i === k || !checked(a.text) || !checked(b.text)) return
        const sim = similarity(a.text, b.text)
        if (sim >= adminData.duplicateThreshold) out.push({ itemIndex: i, field: 'text', code: 'DUPLICATE_IN_FILE', message: `Similar to prompt #${k + 1} in this file (similarity ${sim.toFixed(2)})` })
      }),
    )
    return out
  }

  const jobDto = (j: StoredWritingJob): WritingImportJobDto => {
    const status = jobStatus(j)
    const ready = status === 'preview_ready' || status === 'saved'
    return {
      jobId: j.jobId,
      kind: 'writing_file',
      status,
      attempts: j.attempts,
      error: status === 'failed' ? (j.failure ?? EXTRACTION_FAILED) : (j.waitingAi ?? null),
      createdAt: new Date(j.createdAtMs).toISOString(),
      finishedAt: j.finishedAtMs ? new Date(j.finishedAtMs).toISOString() : null,
      fileName: j.fileName,
      items: ready ? j.items.map((item, i) => ({ ...item, cefrLevel: item.cefrLevel as WritingItemDto['cefrLevel'], questionType: item.questionType as WritingItemDto['questionType'], edited: isEdited(item, j.originals[i]) })) : [],
      warnings: status === 'preview_ready' ? warningsOf(j) : [],
      savedItemIds: j.savedItemIds,
    }
  }

  const summaryOf = (j: StoredWritingJob): ImportJobSummaryDto => {
    const status = jobStatus(j)
    return {
      jobId: j.jobId,
      kind: 'writing_file',
      status,
      attempts: j.attempts,
      error: status === 'failed' ? (j.failure ?? EXTRACTION_FAILED) : (j.waitingAi ?? null),
      fileName: j.fileName,
      itemCount: status === 'preview_ready' || status === 'saved' ? j.items.length : 0,
      createdAt: new Date(j.createdAtMs).toISOString(),
      finishedAt: j.finishedAtMs ? new Date(j.finishedAtMs).toISOString() : null,
    }
  }

  const getJob = (id: string) => d().jobs[id]
  const jobNotFound = () => fail(404, 'IMPORT_NOT_FOUND', 'IMPORT_NOT_FOUND')
  const itemNotFound = () => fail(404, 'QUESTION_NOT_FOUND', 'QUESTION_NOT_FOUND')

  async function route(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/^.*\/v1/, '')
    const method = req.method.toUpperCase()
    const json = async <T,>() => (await req.json().catch(() => ({}))) as T
    let m: RegExpMatchArray | null

    if (method === 'GET' && path === '/admin/listening/options') return options_()
    if (method === 'GET' && path === '/admin/imports') return listJobs(url.searchParams)
    if (method === 'POST' && path === '/admin/imports') return createImport(await json<{ kind?: string; objectPath?: string; fileName?: string }>())
    if ((m = path.match(/^\/admin\/imports\/([^/]+)$/)) && method === 'GET') {
      const j = getJob(m[1]!)
      return j ? reply(200, jobDto(j)) : jobNotFound()
    }
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/preview$/)) && method === 'PATCH') return patchPreview(m[1]!, await json<{ items?: WritingItemDto[] }>())
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/reprocess$/)) && method === 'POST') return reprocess(m[1]!, await json<{ itemIndex?: number | null }>())
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/cancel$/)) && method === 'POST') return cancelJob(m[1]!)
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/save$/)) && method === 'POST') return saveJob(m[1]!)

    if (path === '/admin/question-bank') {
      if (method === 'GET') return listItems(url.searchParams)
      if (method === 'POST') return createItem(await json<Partial<CreateWritingPromptBodyDto>>())
    }
    if ((m = path.match(/^\/admin\/question-bank\/([^/]+)$/))) {
      if (method === 'GET') return getItem(m[1]!)
      if (method === 'PATCH') return patchItem(m[1]!, await json<UpdateQuestionBankItemBodyDto>())
    }
    if ((m = path.match(/^\/admin\/question-bank\/([^/]+)\/retire$/)) && method === 'POST') return retire(m[1]!)

    return fail(404, 'NOT_FOUND', `${method} ${path}`)
  }

  /** `GET /admin/listening/options` (API-30): topic dùng chung cho Writing, giới hạn tệp đề Writing. */
  function options_(): Response {
    const body: ListeningOptionsDto = { voices: VOICES, topics: [...adminData.topics], limits: { ...LISTENING_LIMITS, maxFileBytes: adminData.limits.maxFileBytes } }
    return reply(200, body)
  }

  /** `GET /admin/imports` (API-31): chỉ job Writing của server giả này, lọc `kind` và `status`. */
  function listJobs(q: URLSearchParams): Response {
    const kind = q.get('kind')
    const statuses = (q.get('status') ?? '').split(',').filter(Boolean)
    const rows = kind && kind !== 'writing_file' ? [] : Object.values(d().jobs).filter((j) => statuses.length === 0 || statuses.includes(jobStatus(j)))
    const sorted = [...rows].sort((a, b) => b.createdAtMs - a.createdAtMs)
    const page = Number(q.get('page') ?? 1)
    const limit = Number(q.get('limit') ?? 20)
    const body: ImportJobListDto = { items: sorted.slice((page - 1) * limit, page * limit).map(summaryOf), page, limit, total: sorted.length }
    return reply(200, body)
  }

  function createImport(body: { kind?: string; objectPath?: string; fileName?: string }): Response {
    if (body.kind !== 'writing_file') return fail(422, 'UNSUPPORTED_IMPORT_KIND', 'UNSUPPORTED_IMPORT_KIND')
    // Như server thật: chỉ nhận tệp nằm trong thư mục tải lên của chính Admin này (API-34).
    if (!body.objectPath?.startsWith(`uploads/writing_file/${MOCK_ADMIN_ID}/`) || body.objectPath.includes('..')) return invalid([{ field: 'objectPath', code: 'OBJECT_PATH_INVALID' }])
    const upload = options.uploads.get(body.objectPath)
    if (!upload) return fail(422, 'FILE_EMPTY', 'FILE_EMPTY')
    if (!isWritingImportFileName(upload.fileName)) return fail(422, 'UNSUPPORTED_FILE_TYPE', 'UNSUPPORTED_FILE_TYPE')
    if (upload.size === 0) return fail(422, 'FILE_EMPTY', 'FILE_EMPTY')
    if (upload.size > adminData.limits.maxFileBytes) return fail(422, 'FILE_TOO_LARGE', 'FILE_TOO_LARGE', { maxBytes: adminData.limits.maxFileBytes, bytes: upload.size })
    const job = createJob(upload.fileName, upload.text)
    return reply(202, { ...jobDto(job), status: 'queued', items: [], warnings: [] })
  }

  /** Tạo job từ nội dung tệp (cả đường HTTP lẫn trợ giúp cho test). */
  function createJob(fileName: string, text: string | null): StoredWritingJob {
    d().seq += 1
    const lower = fileName.toLowerCase()
    // Mốc lỗi cả tệp (mã theo openapi `WritingImportJob.error`); extractfail chỉ lỗi lần đầu, các mốc khác luôn lỗi.
    const fileFailure = lower.includes(markers.extractBlocked)
      ? 'EXTRACTION_BLOCKED'
      : lower.includes(markers.noPrompts)
        ? 'NO_PROMPTS'
        : lower.includes(markers.unsupportedFile)
          ? 'UNSUPPORTED_FILE_TYPE'
          : null
    const items = lower.includes(markers.extractFail) || fileFailure ? [] : extractItems(fileName, text).map(withDuplicates)
    const job: StoredWritingJob = {
      jobId: writingUuid('job', d().seq),
      createdAtMs: now(),
      fileName,
      failure: items.length === 0 ? (fileFailure ?? EXTRACTION_FAILED) : null,
      ...(lower.includes(markers.aiQuota) ? { waitingAi: 'AI_QUOTA_EXHAUSTED' } : lower.includes(markers.aiRateLimited) ? { waitingAi: 'AI_RATE_LIMITED' } : {}),
      final: null,
      finishedAtMs: null,
      attempts: 0,
      items,
      originals: items.map((i) => ({ ...i })),
      embedFailLeft: lower.includes(markers.embedFailOnce) ? 1 : 0,
      previewChangedLeft: lower.includes(markers.previewChangedOnce) ? 1 : 0,
      // Mốc dupcheckfail: dịch vụ embedding lỗi lúc trích, chưa thẻ nào được kiểm trùng.
      ...(lower.includes(markers.duplicateCheckUnavailable) ? { checkedTexts: [] } : {}),
      savedItemIds: [],
    }
    d().jobs[job.jobId] = job
    store.save()
    return job
  }

  function editable(j: StoredWritingJob | undefined): Response | null {
    if (!j) return jobNotFound()
    if (jobStatus(j) !== 'preview_ready') return fail(409, 'IMPORT_NOT_EDITABLE', 'IMPORT_NOT_EDITABLE', { status: jobStatus(j) })
    return null
  }

  /** Ghép thẻ gửi lên với thẻ cũ để biết thẻ nào còn lại (mỗi lần sửa chỉ đổi một thẻ hoặc xóa một thẻ). */
  function alignOrigins(previous: StoredItem[], incoming: StoredItem[], originals: StoredItem[]): StoredItem[] {
    if (previous.length === incoming.length) return originals
    const kept: StoredItem[] = []
    let j = 0
    for (let i = 0; i < previous.length; i++) {
      const removedLeft = previous.length - i > incoming.length - j
      if (j < incoming.length && (!removedLeft || previous[i]!.text === incoming[j]!.text)) {
        kept.push(originals[i]!)
        j += 1
      }
    }
    return kept
  }

  function patchPreview(id: string, body: { items?: WritingItemDto[] }): Response {
    const j = getJob(id)
    const blocked = editable(j)
    if (blocked) return blocked
    if (!Array.isArray(body.items) || body.items.length === 0) return invalid([{ field: 'items', code: 'REQUIRED' }])
    const incoming = body.items.map(fromDto)
    j!.originals = alignOrigins(j!.items, incoming, j!.originals)
    j!.items = incoming.map(withDuplicates)
    store.save()
    return reply(200, jobDto(j!))
  }

  function reprocess(id: string, body: { itemIndex?: number | null }): Response {
    const j = getJob(id)
    if (!j) return jobNotFound()
    if (typeof body.itemIndex === 'number') {
      const blocked = editable(j)
      if (blocked) return blocked
      const original = j.originals[body.itemIndex]
      if (!original || !j.items[body.itemIndex]) return invalid([{ field: 'itemIndex', code: 'OUT_OF_RANGE' }])
      // Kiểm lại một thẻ: quay về bản trích gốc, AI đề xuất lại ghi chú chấm nếu bản gốc không có ghi chú từ tệp.
      const fresh: StoredItem = original.noteSource === 'file' ? { ...original } : { ...original, scoringNote: aiNoteFor(original.questionType), noteSource: 'ai' }
      j.items[body.itemIndex] = withDuplicates(fresh)
      if (j.checkedTexts && !j.checkedTexts.includes(fresh.text)) j.checkedTexts = [...j.checkedTexts, fresh.text]
      j.attempts += 1
      store.save()
      return reply(200, jobDto(j))
    }
    // Cả job: chỉ job lỗi hoặc đang xem trước (openapi). Mốc extractfail chỉ áp cho lần xử lý đầu.
    const status = jobStatus(j)
    if (status !== 'failed' && status !== 'preview_ready') return fail(409, 'IMPORT_NOT_REPROCESSABLE', 'IMPORT_NOT_REPROCESSABLE', { status })
    if (j.fileName.toLowerCase().includes(markers.sourceDeleted)) return fail(409, 'IMPORT_SOURCE_DELETED', 'IMPORT_SOURCE_DELETED')
    j.attempts += 1
    const upload = [...options.uploads.values()].find((u) => u.fileName === j.fileName)
    const items = extractItems(j.fileName, upload?.text ?? null).map(withDuplicates)
    j.items = items
    j.originals = items.map((i) => ({ ...i }))
    j.failure = items.length === 0 ? EXTRACTION_FAILED : null
    j.createdAtMs = now()
    store.save()
    return reply(200, { jobId: j.jobId, kind: 'writing_file', status: 'queued', attempts: j.attempts, finishedAt: null })
  }

  function cancelJob(id: string): Response {
    const j = getJob(id)
    if (!j) return jobNotFound()
    const status = jobStatus(j)
    if (status === 'saved' || status === 'cancelled') return fail(409, 'IMPORT_NOT_CANCELLABLE', 'IMPORT_NOT_CANCELLABLE', { status })
    j.final = 'cancelled'
    j.finishedAtMs = now()
    store.save()
    return reply(200, { jobId: j.jobId, kind: 'writing_file', status: 'cancelled', attempts: j.attempts, finishedAt: new Date(j.finishedAtMs).toISOString() })
  }

  const embedFails = (text: string) => text.includes(markers.embedFailText)
  const embeddingDown = () => fail(503, 'EMBEDDING_UNAVAILABLE', 'EMBEDDING_UNAVAILABLE')

  function savePrompt(input: Omit<StoredPrompt, 'itemId' | 'status' | 'createdAt' | 'retiredAt'>): StoredPrompt {
    d().seq += 1
    const itemId = writingUuid('item', d().seq)
    const dto: StoredPrompt = { itemId, ...input, status: 'active', createdAt: new Date(now()).toISOString(), retiredAt: null }
    d().saved[itemId] = { createdAtMs: now(), dto }
    return dto
  }

  function saveJob(id: string): Response {
    const j = getJob(id)
    const blocked = editable(j)
    if (blocked) return blocked
    if (j!.items.length === 0) return invalid([{ field: 'items', code: 'REQUIRED' }])
    const issues = validateWritingItems(j!.items.map(toDraft), rules())
    if (issues.length > 0) return invalid(issues.map((i) => ({ itemIndex: i.itemIndex, field: i.field, code: i.code })))
    // Bản xem trước vừa bị sửa ở nơi khác trong lúc lưu: chưa lưu gì (PR #45).
    if ((j!.previewChangedLeft ?? 0) > 0) {
      j!.previewChangedLeft = 0
      store.save()
      return fail(409, 'IMPORT_PREVIEW_CHANGED', 'IMPORT_PREVIEW_CHANGED')
    }
    // Tính embedding trước giao dịch: lỗi thì không lưu gì, job vẫn xem trước được.
    if (j!.embedFailLeft > 0) {
      j!.embedFailLeft -= 1
      store.save()
      return embeddingDown()
    }
    if (j!.items.some((i) => embedFails(i.text))) return embeddingDown()
    const ids = j!.items.map((item) => savePrompt({ text: item.text, scoringNote: item.scoringNote, topic: item.topic, cefrLevel: item.cefrLevel, questionType: item.questionType, minWords: item.minWords, maxWords: item.maxWords }).itemId)
    j!.savedItemIds = ids
    j!.final = 'saved'
    j!.finishedAtMs = now()
    store.save()
    const out: SaveImportResultDto = { jobId: j!.jobId, itemIds: ids }
    return reply(200, out)
  }

  /** Luật đề (BR-34) cho một đề; lỗi theo trường, không có itemIndex. */
  const ruleIssues = (p: Omit<StoredItem, 'duplicates' | 'noteSource'>) =>
    validateWritingItems([{ ...p, noteSource: 'file', duplicates: [] }], rules()).map((i) => ({ field: i.field, code: i.code }))

  function createItem(body: Partial<CreateWritingPromptBodyDto>): Response {
    const p = {
      text: (body.text ?? '').trim(),
      scoringNote: (body.rubricHint ?? '').trim(),
      topic: body.topic ?? '',
      cefrLevel: body.cefrLevel ?? '',
      questionType: body.taskType ?? '',
      minWords: body.minWords ?? 0,
      maxWords: body.maxWords ?? 0,
    }
    const issues = ruleIssues(p)
    if (issues.length > 0) return invalid(issues)
    if (embedFails(p.text)) return embeddingDown()
    const dto = savePrompt(p)
    store.save()
    const out: CreateWritingPromptResultDto = { item: detailOf(dto), duplicates: duplicatesOf(dto.text).filter((x) => x.itemId !== dto.itemId) }
    return reply(201, out)
  }

  function getItem(id: string): Response {
    const stored = d().saved[id]
    return stored ? reply(200, detailOf(stored.dto)) : itemNotFound()
  }

  /** PATCH chỉ nhận nội dung, ghi chú chấm và khoảng số từ (openapi); topic, level, loại bài giữ nguyên. */
  function patchItem(id: string, body: UpdateQuestionBankItemBodyDto): Response {
    const stored = d().saved[id]
    if (!stored) return itemNotFound()
    if (stored.dto.status === 'retired') return fail(409, 'QUESTION_RETIRED', 'QUESTION_RETIRED')
    const next = {
      ...stored.dto,
      text: body.text !== undefined ? body.text.trim() : stored.dto.text,
      scoringNote: body.rubricHint !== undefined ? body.rubricHint.trim() : stored.dto.scoringNote,
      minWords: body.minWords ?? stored.dto.minWords,
      maxWords: body.maxWords ?? stored.dto.maxWords,
    }
    const issues = ruleIssues(next)
    if (issues.length > 0) return invalid(issues)
    // Đổi nội dung tính lại embedding (BR-14): lỗi thì giữ nguyên bản cũ.
    if (next.text !== stored.dto.text && embedFails(next.text)) return embeddingDown()
    stored.dto = next
    store.save()
    return reply(200, detailOf(stored.dto))
  }

  function retire(id: string): Response {
    const stored = d().saved[id]
    if (!stored) return itemNotFound()
    if (stored.dto.status !== 'retired') {
      stored.dto.status = 'retired'
      stored.dto.retiredAt = new Date(now()).toISOString()
      store.save()
    }
    return reply(200, detailOf(stored.dto))
  }

  function listItems(q: URLSearchParams): Response {
    if ((q.get('skill') ?? 'writing') !== 'writing') return invalid([{ field: 'skill', code: 'INVALID' }])
    const needle = normalizeVi(q.get('q') ?? '')
    let rows = Object.values(d().saved).filter((s) => {
      const c = s.dto
      if (needle && !normalizeVi(c.text).includes(needle)) return false
      if (q.get('topic') && c.topic !== q.get('topic')) return false
      if (q.get('cefrLevel') && c.cefrLevel !== q.get('cefrLevel')) return false
      // PENDING API-77
      if (q.get('taskType') && c.questionType !== q.get('taskType')) return false
      if (q.get('status') && c.status !== q.get('status')) return false
      return true
    })
    // PENDING API-77: sort theo tên trường của dòng openapi; trường hoặc dạng khác → 422. Mặc định mới nhất trước như server thật.
    // Danh sách riêng của server giả (không dùng hằng của app) để test bắt được khi app gửi trường không có trong đề xuất.
    const rawSort = q.get('sort') ?? 'createdAt:desc'
    if (!/^[A-Za-z]+:(asc|desc)$/.test(rawSort) || !WRITING_LIST_SORT_FIELDS.includes(rawSort.split(':')[0]!)) return invalid([{ field: 'sort', code: 'INVALID' }])
    const [field, dir] = rawSort.split(':')
    const sign = dir === 'asc' ? 1 : -1
    const key = (s: (typeof rows)[number]): string | number => {
      switch (field) {
        case 'title': return s.dto.text.toLowerCase()
        case 'topic': return s.dto.topic
        case 'cefrLevel': return s.dto.cefrLevel
        case 'taskType': return s.dto.questionType
        case 'minWords': return s.dto.minWords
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
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return invalid([{ field: 'limit', code: 'INVALID' }])
    const body: QuestionBankListDto = { items: rows.slice((page - 1) * limit, page * limit).map((s) => rowOf(s.dto)), page, limit, total: rows.length }
    return reply(200, body)
  }

  const fetchImpl = async (input: Request): Promise<Response> => {
    await sleep(latency)
    return route(input)
  }

  return {
    fetch: fetchImpl,
    store,
    /** Cho test và trợ giúp dev: tạo job bỏ qua HTTP, đọc DTO của job. */
    internals: { jobDto, jobStatus, createJob },
  }
}

export type MockWritingServer = ReturnType<typeof createMockWritingServer>
