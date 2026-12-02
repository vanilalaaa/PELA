import { validateWritingItems, type WritingItemDraft, type WritingRules } from '@pela/domain'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import { normalizeVi } from '@/core/format'
import { isWritingImportFileName } from '../../application/importFileTypes'
import type { WritingImportJobDto, WritingItemDto, WritingItemInputDto, WritingListItemDto, WritingListDto, WritingSavedItemDto } from '../pendingContracts'
import { fromItemDraft, toItemDraft } from '../writingMappers'
import { fail, reply, sleep } from './mockHttp'
import type { MockUploadRegistry } from './mockFileUploader'
import { aiNoteFor, extractItems, similarity } from './mockWritingExtract'
import { createMockWritingStore, writingUuid, type MockWritingStore, type StoredWritingJob } from './mockWritingStore'
import type { StorageLike } from './mockListeningStore'

/**
 * SERVER GIẢ cho Question Bank · Writing: một `fetch` mô phỏng các endpoint của Bảng 6.13 (kiểu tạm ở pendingContracts.ts) để
 * `ApiWritingImportRepository` chạy nguyên vẹn, kể cả bộ chuyển DTO → domain. `MOCK_WRITING_PENDING_ENDPOINTS` là chỗ DUY NHẤT
 * liệt kê những gì chưa có trong openapi để gỡ khi backend có.
 *
 * Mốc mô phỏng (xem `writing-admin.json`): tên tệp chứa `extractfail` → lần xử lý đầu lỗi EXTRACTION_FAILED (xử lý lại thì qua);
 * tên tệp chứa `embedfail` → lần lưu đầu trả 503 EMBEDDING_UNAVAILABLE (lưu lại thì qua); đề chứa `EMBEDFAIL` → luôn 503.
 */
export const MOCK_WRITING_PENDING_ENDPOINTS = [
  'POST /admin/uploads',
  'POST /admin/imports (kind=writing_file)',
  'GET|PATCH /admin/imports/{jobId}/preview|reprocess|cancel|save (writing)',
  'GET|POST /admin/question-bank (skill=writing, manual create)',
  'GET|PATCH /admin/question-bank/{itemId}',
  'POST /admin/question-bank/{itemId}/retire',
] as const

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

/** Thẻ đã khác kết quả trích gốc ở trường nào do Admin sửa được (duplicates và noteSource do server tính). */
const isEdited = (item: WritingItemDto, original: WritingItemDto | undefined) =>
  !!original && (['text', 'scoringNote', 'minWords', 'maxWords', 'topic', 'cefrLevel', 'questionType'] as const).some((k) => item[k] !== original[k])

export function createMockWritingServer(options: MockWritingServerOptions) {
  const now = options.now ?? Date.now
  const store = options.store ?? createMockWritingStore({ storage: options.storage ?? null, now })
  const latency = options.latencyMs ?? 0
  const queuedMs = options.jobQueuedMs ?? 0
  const processingMs = options.jobProcessingMs ?? 0
  const d = () => store.data

  const jobStatus = (j: StoredWritingJob): WritingImportJobDto['status'] => {
    if (j.final) return j.final
    const age = now() - j.createdAtMs
    if (age < queuedMs) return 'queued'
    if (age < queuedMs + processingMs) return 'processing'
    return j.items.length === 0 && j.failure ? 'failed' : 'preview_ready'
  }

  const drafts = (j: StoredWritingJob): WritingItemDraft[] => j.items.map(toItemDraft)

  /** Duplicate do server tính lại theo nội dung hiện tại của thẻ (so với đề đang dùng). */
  const duplicatesOf = (text: string): WritingItemDto['duplicates'] =>
    Object.values(d().saved)
      .filter((s) => s.dto.status === 'active')
      .map((s) => ({ itemId: s.dto.itemId, similarity: Math.round(similarity(text, s.dto.text) * 100) / 100 }))
      .filter((x) => x.similarity >= adminData.duplicateThreshold)
      .sort((a, b) => b.similarity - a.similarity)

  const withDuplicates = (item: WritingItemDto): WritingItemDto => ({ ...item, duplicates: duplicatesOf(item.text) })

  const jobDto = (j: StoredWritingJob): WritingImportJobDto => {
    const status = jobStatus(j)
    const ready = status === 'preview_ready' || status === 'saved' || status === 'cancelled'
    return {
      jobId: j.jobId,
      kind: 'writing_file',
      status,
      attempts: j.attempts,
      error: status === 'failed' ? (j.failure ?? EXTRACTION_FAILED) : null,
      createdAt: new Date(j.createdAtMs).toISOString(),
      finishedAt: j.finishedAtMs ? new Date(j.finishedAtMs).toISOString() : null,
      fileName: j.fileName,
      items: ready && status !== 'cancelled' ? j.items.map((item, i) => ({ ...item, edited: isEdited(item, j.originals[i]) })) : [],
      warnings: status === 'preview_ready' ? validateWritingItems(drafts(j), rules()).map((i) => ({ itemIndex: i.itemIndex, field: i.field, code: i.code, message: i.code })) : [],
      savedItemIds: j.savedItemIds,
    }
  }

  const getJob = (id: string) => d().jobs[id]
  const notFound = (code: string) => fail(404, code, code)

  async function route(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/^.*\/v1/, '')
    const method = req.method.toUpperCase()
    let m: RegExpMatchArray | null

    if (method === 'POST' && path === '/admin/imports') return createImport((await req.json()) as { kind?: string; objectPath?: string; fileName?: string })
    if ((m = path.match(/^\/admin\/imports\/([^/]+)$/)) && method === 'GET') {
      const j = getJob(m[1]!)
      return j ? reply(200, jobDto(j)) : notFound('IMPORT_JOB_NOT_FOUND')
    }
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/preview$/)) && method === 'PATCH') return patchPreview(m[1]!, (await req.json()) as { items?: WritingItemDto[] })
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/reprocess$/)) && method === 'POST') return reprocess(m[1]!, (await req.json().catch(() => ({}))) as { itemIndex?: number | null })
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/cancel$/)) && method === 'POST') return cancelJob(m[1]!)
    if ((m = path.match(/^\/admin\/imports\/([^/]+)\/save$/)) && method === 'POST') return saveJob(m[1]!)

    if (path === '/admin/question-bank') {
      if (method === 'GET') return listItems(url.searchParams)
      if (method === 'POST') return createItem((await req.json()) as WritingItemInputDto)
    }
    if ((m = path.match(/^\/admin\/question-bank\/([^/]+)$/))) {
      if (method === 'GET') {
        const s = d().saved[m[1]!]
        return s ? reply(200, s.dto) : notFound('ITEM_NOT_FOUND')
      }
      if (method === 'PATCH') return patchItem(m[1]!, (await req.json()) as WritingItemInputDto)
    }
    if ((m = path.match(/^\/admin\/question-bank\/([^/]+)\/retire$/)) && method === 'POST') return retire(m[1]!)

    return fail(404, 'NOT_FOUND', `${method} ${path}`)
  }

  function createImport(body: { kind?: string; objectPath?: string; fileName?: string }): Response {
    if (body.kind !== 'writing_file') return fail(422, 'UNSUPPORTED_IMPORT_KIND', 'UNSUPPORTED_IMPORT_KIND')
    const upload = body.objectPath ? options.uploads.get(body.objectPath) : undefined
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
    const items = lower.includes(markers.extractFail) ? [] : extractItems(fileName, text).map(withDuplicates)
    const job: StoredWritingJob = {
      jobId: writingUuid('job', d().seq),
      createdAtMs: now(),
      fileName,
      failure: items.length === 0 ? EXTRACTION_FAILED : null,
      final: null,
      finishedAtMs: null,
      attempts: 0,
      items,
      originals: items.map((i) => ({ ...i })),
      embedFailLeft: lower.includes(markers.embedFailOnce) ? 1 : 0,
      savedItemIds: [],
    }
    d().jobs[job.jobId] = job
    store.save()
    return job
  }

  function editable(j: StoredWritingJob | undefined): Response | null {
    if (!j) return notFound('IMPORT_JOB_NOT_FOUND')
    if (jobStatus(j) !== 'preview_ready') return fail(409, 'IMPORT_NOT_EDITABLE', 'IMPORT_NOT_EDITABLE')
    return null
  }

  /** Ghép thẻ gửi lên với thẻ cũ để biết thẻ nào còn lại (mỗi lần sửa chỉ đổi một thẻ hoặc xóa một thẻ). */
  function alignOrigins(previous: WritingItemDto[], incoming: WritingItemDto[], originals: WritingItemDto[]): WritingItemDto[] {
    if (previous.length === incoming.length) return originals
    const kept: WritingItemDto[] = []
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
    const incoming = body.items ?? []
    j!.originals = alignOrigins(j!.items, incoming, j!.originals)
    j!.items = incoming.map((i) => withDuplicates({ ...fromItemDraft(toItemDraft(i)) }))
    store.save()
    return reply(200, jobDto(j!))
  }

  function reprocess(id: string, body: { itemIndex?: number | null }): Response {
    const j = getJob(id)
    if (!j) return notFound('IMPORT_JOB_NOT_FOUND')
    if (typeof body.itemIndex === 'number') {
      const blocked = editable(j)
      if (blocked) return blocked
      const original = j.originals[body.itemIndex]
      if (!original || !j.items[body.itemIndex]) return notFound('ITEM_NOT_FOUND')
      // Kết quả mới của một thẻ: quay về bản trích gốc, AI đề xuất lại ghi chú chấm nếu bản gốc không có ghi chú từ tệp.
      const fresh: WritingItemDto = original.noteSource === 'file' ? { ...original } : { ...original, scoringNote: aiNoteFor(original.questionType), noteSource: 'ai' }
      j.items[body.itemIndex] = withDuplicates(fresh)
      j.attempts += 1
      store.save()
      return reply(200, jobDto(j))
    }
    // Cả job: chỉ cho job lỗi (Thử lại). Mốc extractfail chỉ áp cho lần xử lý đầu.
    if (jobStatus(j) !== 'failed') return fail(409, 'IMPORT_NOT_EDITABLE', 'IMPORT_NOT_EDITABLE')
    j.attempts += 1
    const upload = [...options.uploads.values()].find((u) => u.fileName === j.fileName)
    const items = extractItems(j.fileName, upload?.text ?? null).map(withDuplicates)
    j.items = items
    j.originals = items.map((i) => ({ ...i }))
    j.failure = items.length === 0 ? EXTRACTION_FAILED : null
    j.createdAtMs = now()
    store.save()
    return reply(200, { ...jobDto(j), status: 'queued', items: [], warnings: [] })
  }

  function cancelJob(id: string): Response {
    const j = getJob(id)
    if (!j) return notFound('IMPORT_JOB_NOT_FOUND')
    const status = jobStatus(j)
    if (status === 'saved' || status === 'cancelled') return fail(409, 'IMPORT_NOT_EDITABLE', 'IMPORT_NOT_EDITABLE')
    j.final = 'cancelled'
    j.finishedAtMs = now()
    store.save()
    return reply(200, jobDto(j))
  }

  const embedFails = (text: string) => text.includes(markers.embedFailText)
  const embeddingDown = () => fail(503, 'EMBEDDING_UNAVAILABLE', 'EMBEDDING_UNAVAILABLE')

  function saveJob(id: string): Response {
    const j = getJob(id)
    const blocked = editable(j)
    if (blocked) return blocked
    if (j!.items.length === 0) return fail(422, 'NO_ITEMS', 'NO_ITEMS')
    const issues = validateWritingItems(drafts(j!), rules())
    if (issues.length > 0) return fail(422, 'WRITING_ITEM_INVALID', 'WRITING_ITEM_INVALID', { issues })
    // Tính embedding trong cùng giao dịch: lỗi thì không lưu gì, job vẫn xem trước được.
    if (j!.embedFailLeft > 0) {
      j!.embedFailLeft -= 1
      store.save()
      return embeddingDown()
    }
    if (j!.items.some((i) => embedFails(i.text))) return embeddingDown()
    const ids: string[] = []
    for (const item of j!.items) {
      d().seq += 1
      const itemId = writingUuid('item', d().seq)
      d().saved[itemId] = {
        createdAtMs: now(),
        dto: { itemId, text: item.text, scoringNote: item.scoringNote, topic: item.topic, cefrLevel: item.cefrLevel, questionType: item.questionType, minWords: item.minWords, maxWords: item.maxWords, status: 'active', createdAt: new Date(now()).toISOString(), retiredAt: null },
      }
      ids.push(itemId)
    }
    j!.savedItemIds = ids
    j!.final = 'saved'
    j!.finishedAtMs = now()
    store.save()
    return reply(200, { jobId: j!.jobId, itemIds: ids })
  }

  const draftOf = (input: WritingItemInputDto): WritingItemDraft => ({ ...input, noteSource: 'file', duplicates: [] })

  function createItem(input: WritingItemInputDto): Response {
    const issues = validateWritingItems([draftOf(input)], rules())
    if (issues.length > 0) return fail(422, 'WRITING_ITEM_INVALID', 'WRITING_ITEM_INVALID', { issues })
    if (embedFails(input.text)) return embeddingDown()
    d().seq += 1
    const itemId = writingUuid('item', d().seq)
    const dto: WritingSavedItemDto = { itemId, ...input, status: 'active', createdAt: new Date(now()).toISOString(), retiredAt: null }
    d().saved[itemId] = { dto, createdAtMs: now() }
    store.save()
    return reply(201, dto)
  }

  function patchItem(id: string, input: WritingItemInputDto): Response {
    const stored = d().saved[id]
    if (!stored) return notFound('ITEM_NOT_FOUND')
    if (stored.dto.status === 'retired') return fail(409, 'ITEM_RETIRED', 'ITEM_RETIRED')
    const issues = validateWritingItems([draftOf(input)], rules())
    if (issues.length > 0) return fail(422, 'WRITING_ITEM_INVALID', 'WRITING_ITEM_INVALID', { issues })
    // Sửa đề tính lại embedding (A1): lỗi thì giữ nguyên bản cũ.
    if (embedFails(input.text)) return embeddingDown()
    stored.dto = { ...stored.dto, ...input }
    store.save()
    return reply(200, stored.dto)
  }

  function retire(id: string): Response {
    const stored = d().saved[id]
    if (!stored) return notFound('ITEM_NOT_FOUND')
    if (stored.dto.status !== 'retired') {
      stored.dto.status = 'retired'
      stored.dto.retiredAt = new Date(now()).toISOString()
      store.save()
    }
    return reply(200, stored.dto)
  }

  function listItems(q: URLSearchParams): Response {
    if (q.get('skill') !== 'writing') return fail(422, 'VALIDATION_FAILED', 'VALIDATION_FAILED', [{ field: 'skill', code: 'INVALID' }])
    const needle = normalizeVi(q.get('q') ?? '')
    let rows = Object.values(d().saved).filter((s) => {
      const c = s.dto
      if (needle && !normalizeVi(c.text).includes(needle)) return false
      if (q.get('topic') && c.topic !== q.get('topic')) return false
      if (q.get('cefrLevel') && c.cefrLevel !== q.get('cefrLevel')) return false
      if (q.get('questionType') && c.questionType !== q.get('questionType')) return false
      if (q.get('status') && c.status !== q.get('status')) return false
      return true
    })
    const [field = 'createdAt', dir = 'desc'] = (q.get('sort') ?? 'createdAt:desc').split(':')
    const sign = dir === 'asc' ? 1 : -1
    const key = (s: (typeof rows)[number]): string | number => {
      switch (field) {
        case 'text': return s.dto.text.toLowerCase()
        case 'topic': return s.dto.topic
        case 'cefrLevel': return s.dto.cefrLevel
        case 'questionType': return s.dto.questionType
        case 'minWords': return s.dto.minWords
        case 'maxWords': return s.dto.maxWords
        default: return s.createdAtMs
      }
    }
    rows = [...rows].sort((a, b) => {
      const x = key(a)
      const y = key(b)
      return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi'))
    })
    const page = Math.max(1, Number(q.get('page') ?? 1))
    const pageSize = Math.min(200, Math.max(1, Number(q.get('pageSize') ?? 20)))
    const items: WritingListItemDto[] = rows.slice((page - 1) * pageSize, page * pageSize).map((s) => {
      const { scoringNote: _note, retiredAt: _retired, ...row } = s.dto
      return row
    })
    const body: WritingListDto = { items, total: rows.length }
    return reply(200, body)
  }

  const fetchImpl = async (input: Request): Promise<Response> => {
    await sleep(latency)
    return route(input)
  }

  return {
    fetch: fetchImpl,
    store,
    /** Cho catalog giả (topic và giới hạn, dải job): đọc trực tiếp kho. */
    internals: { jobDto, jobStatus, createJob },
  }
}

export type MockWritingServer = ReturnType<typeof createMockWritingServer>
