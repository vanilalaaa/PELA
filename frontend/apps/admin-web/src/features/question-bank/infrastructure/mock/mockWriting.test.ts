// @vitest-environment node
import { ApiRequestError } from '@pela/api-contract'
import adminData from '@pela/fixtures/mock/writing-admin.json'
import sampleTxt from '@pela/fixtures/mock/writing-import.txt?raw'
import { describe, expect, it } from 'vitest'
import { mapImportError } from '../../application/importErrors'
import type { WritingItemInput, WritingJob, WritingListQuery } from '../../application/writingTypes'
import { createMockWriting, type MockWriting } from './createMockWriting'
import { createMockWritingServer } from './mockWritingServer'
import type { StorageLike } from '../mock/mockListeningStore'

const file = (text: string, name = 'Writing-Prompts-A1.txt') => new File([text], name, { type: 'text/plain' })
const query = (over: Partial<WritingListQuery> = {}): WritingListQuery => ({ q: '', topic: null, cefrLevel: null, questionType: null, status: null, sort: null, page: 1, pageSize: 20, ...over })
const input = (over: Partial<WritingItemInput> = {}): WritingItemInput => ({ text: 'Write about your best friend and why you like them.', scoringNote: 'Nêu đủ ý.', topic: 'Daily Life', cefrLevel: 'A1', questionType: 'paragraph', minWords: 20, maxWords: 40, ...over })

async function ready(m: MockWriting, text = sampleTxt, name?: string): Promise<WritingJob> {
  const queued = await m.import.uploadImport(file(text, name))
  expect(queued.status).toBe('queued')
  return m.import.getImport(queued.jobId)
}
const failureOf = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    expect(e).toBeInstanceOf(ApiRequestError)
    return mapImportError(e)
  }
  throw new Error('expected rejection')
}

describe('mock Writing: nhập', () => {
  it('tải tệp .txt mẫu: job queued rồi preview_ready với 28 thẻ, ghi chú AI và từ tệp', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    expect(job.status).toBe('preview_ready')
    expect(job.items).toHaveLength(28)
    expect(job.items[0]).toMatchObject({ topic: 'Travel', questionType: 'email', cefrLevel: 'A1', minWords: 20, maxWords: 40, noteSource: 'ai' })
    expect(job.items[3]!.noteSource).toBe('file')
    expect(job.issues).toEqual([])
  })

  it('cảnh báo trùng: đề mẫu giống đề đã lưu thì có duplicates kèm độ giống; đề khác thì không', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    const withDup = job.items.filter((i) => i.duplicates.length > 0)
    expect(withDup.length).toBeGreaterThan(0)
    expect(withDup[0]!.duplicates[0]!.similarity).toBeGreaterThanOrEqual(adminData.duplicateThreshold)
    const unique = await ready(m, '1. [Travel - email] Describe a completely unrelated adventure involving zebras and submarines yesterday. (~20-40 words)')
    expect(unique.items[0]!.duplicates).toEqual([])
  })

  it('.docx dùng tệp mẫu theo cấp trong tên tệp; sai định dạng, rỗng, quá cỡ bị từ chối', async () => {
    const m = createMockWriting()
    const docx = await m.import.uploadImport(new File(['x'], 'Writing-Prompts-A1.docx'))
    expect((await m.import.getImport(docx.jobId)).items.length).toBe(28)
    expect(await failureOf(m.import.uploadImport(new File(['x'], 'de.doc')))).toEqual({ kind: 'unsupportedType' })
    expect(await failureOf(m.import.uploadImport(new File([''], 'de.txt')))).toEqual({ kind: 'fileEmpty' })
    const big = new File([new Uint8Array(adminData.limits.maxFileBytes + 1)], 'big.txt')
    expect(await failureOf(m.import.uploadImport(big))).toEqual({ kind: 'fileTooLarge', maxMb: 5 })
  })

  it('mốc extractfail: job failed EXTRACTION_FAILED, "Thử lại" (reprocess cả job) lần hai thành công', async () => {
    const m = createMockWriting()
    const job = await ready(m, sampleTxt, 'extractfail-A1.txt')
    expect(job).toMatchObject({ status: 'failed', error: 'EXTRACTION_FAILED', items: [] })
    // Xử lý lại cả job chỉ trả trạng thái rút gọn (openapi); repository đọc lại job (mock không có độ trễ nên đã xong).
    const retried = await m.import.reprocess(job.jobId, null)
    expect(retried.status).toBe('preview_ready')
    expect(retried.attempts).toBe(1)
  })

  it('tệp .txt không có dòng đề nào: failed EXTRACTION_FAILED', async () => {
    const job = await ready(createMockWriting(), 'not a prompt list at all')
    expect(job).toMatchObject({ status: 'failed', error: 'EXTRACTION_FAILED' })
  })

  it('sửa thẻ tự lưu (PATCH preview), tính lại duplicates và lỗi theo thẻ; xóa thẻ = gửi danh sách ngắn hơn', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    const items = job.items.map((i) => ({ ...i }))
    items[1] = { ...items[1]!, text: '', topic: 'Sports' }
    const after = await m.import.patchPreview(job.jobId, items)
    expect(after.issues.map((i) => [i.itemIndex, i.code])).toEqual([[1, 'TEXT_REQUIRED'], [1, 'TOPIC_UNKNOWN']])
    const removed = await m.import.patchPreview(job.jobId, items.slice(2))
    expect(removed.items).toHaveLength(26)
  })

  it('Xử lý lại một thẻ: chỉ kiểm lại đề trùng, giữ nguyên nội dung đã sửa (như backend); thẻ lạ → 422', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    const items = job.items.map((i) => ({ ...i }))
    items[0] = { ...items[0]!, text: 'Edited text', scoringNote: 'Tu sua', minWords: 25 }
    await m.import.patchPreview(job.jobId, items)
    const out = await m.import.reprocess(job.jobId, 0)
    expect(out.items[0]).toMatchObject({ text: 'Edited text', scoringNote: 'Tu sua', minWords: 25, edited: true })
    expect(out.items[0]!.duplicates).toEqual([])
    await expect(m.import.reprocess(job.jobId, 99)).rejects.toMatchObject({ status: 422, code: 'VALIDATION_FAILED', details: [{ field: 'itemIndex', code: 'OUT_OF_RANGE' }] })
  })

  it('Xử lý lại đúng thẻ sau khi đã xóa một thẻ phía trước', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    const withoutFirst = job.items.slice(1)
    await m.import.patchPreview(job.jobId, withoutFirst)
    const edited = withoutFirst.map((i) => ({ ...i }))
    edited[0] = { ...edited[0]!, text: 'Changed' }
    await m.import.patchPreview(job.jobId, edited)
    const out = await m.import.reprocess(job.jobId, 0)
    expect(out.items[0]!.text).toBe('Changed')
    expect(out.items[1]!.text).toBe(job.items[2]!.text)
  })

  it('hủy job: cancelled và không sửa được nữa (409)', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    expect((await m.import.cancel(job.jobId)).status).toBe('cancelled')
    expect(await failureOf(m.import.patchPreview(job.jobId, []))).toEqual({ kind: 'notEditable' })
  })
})

describe('mock Writing: lưu', () => {
  it('lưu job hợp lệ tạo đề active trong kho; job chuyển saved; lưu lại → 409', async () => {
    const m = createMockWriting()
    const before = (await m.catalog.listItems(query())).total
    const job = await ready(m)
    const result = await m.import.save(job.jobId)
    expect(result.itemIds).toHaveLength(28)
    expect((await m.catalog.listItems(query())).total).toBe(before + 28)
    expect((await m.import.getImport(job.jobId)).status).toBe('saved')
    expect(await failureOf(m.import.save(job.jobId))).toEqual({ kind: 'notEditable' })
  })

  it('còn thẻ lỗi: 422 VALIDATION_FAILED kèm details [{itemIndex, field, code}], không lưu gì', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    const items = job.items.map((i) => ({ ...i }))
    items[2] = { ...items[2]!, scoringNote: '' }
    await m.import.patchPreview(job.jobId, items)
    const before = (await m.catalog.listItems(query())).total
    try {
      await m.import.save(job.jobId)
      throw new Error('expected rejection')
    } catch (e) {
      expect(e).toMatchObject({ status: 422, code: 'VALIDATION_FAILED', details: [{ itemIndex: 2, field: 'scoringNote', code: 'SCORING_NOTE_REQUIRED' }] })
    }
    expect((await m.catalog.listItems(query())).total).toBe(before)
  })

  it('không gửi được danh sách thẻ rỗng (openapi `items` minItems 1): 422', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    await expect(m.import.patchPreview(job.jobId, [])).rejects.toMatchObject({ status: 422, code: 'VALIDATION_FAILED' })
  })

  it('mốc previewchanged: lần lưu đầu 409 IMPORT_PREVIEW_CHANGED, chưa lưu gì; lưu lại thành công', async () => {
    const m = createMockWriting()
    const job = await ready(m, sampleTxt, 'previewchanged-A1.txt')
    expect(await failureOf(m.import.save(job.jobId))).toEqual({ kind: 'previewChanged' })
    expect((await m.import.getImport(job.jobId)).status).toBe('preview_ready')
    expect((await m.import.save(job.jobId)).itemIds).toHaveLength(28)
  })

  it('mốc sourcedeleted: xử lý lại cả job 409 IMPORT_SOURCE_DELETED; mốc dupcheckfail: cảnh báo cả tệp, không chặn lưu', async () => {
    const m = createMockWriting()
    const gone = await ready(m, sampleTxt, 'sourcedeleted-A1.txt')
    expect(await failureOf(m.import.reprocess(gone.jobId, null))).toEqual({ kind: 'sourceDeleted' })
    const unchecked = await ready(m, sampleTxt, 'dupcheckfail-A1.txt')
    expect(unchecked.warnings).toEqual([{ itemIndex: null, code: 'DUPLICATE_CHECK_UNAVAILABLE' }])
    expect(unchecked.issues).toEqual([])
  })

  it('hai thẻ giống nhau trong tệp: cảnh báo DUPLICATE_IN_FILE ở cả hai thẻ, không chặn lưu', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    const items = job.items.map((i) => ({ ...i }))
    items[1] = { ...items[1]!, text: items[0]!.text }
    const out = await m.import.patchPreview(job.jobId, items)
    expect(out.warnings).toEqual(expect.arrayContaining([{ itemIndex: 0, code: 'DUPLICATE_IN_FILE' }, { itemIndex: 1, code: 'DUPLICATE_IN_FILE' }]))
    expect(out.issues).toEqual([])
  })

  it('mốc embedfail: lần lưu đầu 503 EMBEDDING_UNAVAILABLE, giữ nguyên bản xem trước, lưu lại thành công', async () => {
    const m = createMockWriting()
    const job = await ready(m, sampleTxt, 'embedfail-A1.txt')
    const before = (await m.catalog.listItems(query())).total
    expect(await failureOf(m.import.save(job.jobId))).toEqual({ kind: 'embeddingUnavailable' })
    expect((await m.catalog.listItems(query())).total).toBe(before)
    expect((await m.import.getImport(job.jobId)).status).toBe('preview_ready')
    expect((await m.import.save(job.jobId)).itemIds).toHaveLength(28)
  })

  it('đề chứa EMBEDFAIL luôn 503 (lưu, sửa, tạo thủ công)', async () => {
    const m = createMockWriting()
    const job = await ready(m)
    const items = job.items.map((i) => ({ ...i }))
    items[0] = { ...items[0]!, text: `${items[0]!.text} ${adminData.markers.embedFailText}` }
    await m.import.patchPreview(job.jobId, items)
    expect(await failureOf(m.import.save(job.jobId))).toEqual({ kind: 'embeddingUnavailable' })
    expect(await failureOf(m.import.createItem(input({ text: `x ${adminData.markers.embedFailText}` })))).toEqual({ kind: 'embeddingUnavailable' })
  })
})

describe('mock Writing: danh sách, sửa, ngừng sử dụng', () => {
  it('sắp xếp (enum openapi, API-77): nhận trường Writing; trường của Listening, tên domain cũ hoặc trường lạ → 422', async () => {
    const m = createMockWriting()
    for (const field of ['title', 'taskType', 'topic', 'cefrLevel', 'minWords', 'createdAt']) {
      expect((await m.catalog.listItems(query({ sort: { field, dir: 'asc' } }))).total).toBeGreaterThan(0)
    }
    // Gọi thẳng server giả: repository đã lọc trường trước khi gửi.
    const server = createMockWritingServer({ uploads: new Map() })
    for (const field of ['durationSec', 'orderIndex', 'text', 'questionType', 'maxWords']) {
      const res = await server.fetch(new Request(`http://mock.pela.local/v1/admin/question-bank?skill=writing&sort=${field}:asc`))
      expect(res.status, field).toBe(422)
      expect((await res.json()).error).toMatchObject({ code: 'VALIDATION_FAILED', details: [{ field: 'sort', code: 'INVALID' }] })
    }
  })

  it('danh sách phân trang phía server, lọc và tìm không dấu', async () => {
    const m = createMockWriting()
    const all = await m.catalog.listItems(query())
    expect(all.total).toBe(adminData.seedItems.length)
    expect(all.items).toHaveLength(20)
    expect((await m.catalog.listItems(query({ page: 3 }))).items).toHaveLength(adminData.seedItems.length - 40)
    const retired = await m.catalog.listItems(query({ status: 'retired' }))
    expect(retired.items.every((i) => i.status === 'retired')).toBe(true)
    expect(retired.total).toBeGreaterThan(0)
    expect((await m.catalog.listItems(query({ cefrLevel: 'B2' }))).items.every((i) => i.cefrLevel === 'B2')).toBe(true)
    expect((await m.catalog.listItems(query({ q: 'TRIP' }))).total).toBeGreaterThan(0)
    expect((await m.catalog.listItems(query({ sort: { field: 'cefrLevel', dir: 'desc' } }))).items[0]!.cefrLevel).toBe('C2')
  })

  it('sửa đề đã lưu; sai luật 422; đề đã ngừng 409', async () => {
    const m = createMockWriting()
    const { items } = await m.catalog.listItems(query({ status: 'active' }))
    const id = items[0]!.itemId
    const saved = await m.import.updateItem(id, input({ text: 'New prompt text for this item please.' }))
    expect(saved.text).toBe('New prompt text for this item please.')
    await expect(m.import.updateItem(id, input({ minWords: 5 }))).rejects.toMatchObject({ status: 422, code: 'VALIDATION_FAILED' })
    // Luật mới (PR #45): min bằng max cũng là lỗi.
    expect(await failureOf(m.import.updateItem(id, input({ minWords: 100, maxWords: 100 })))).toMatchObject({ kind: 'itemInvalid' })
    await m.import.retireItem(id)
    expect(await failureOf(m.import.updateItem(id, input()))).toEqual({ kind: 'itemRetired' })
  })

  it('ngừng sử dụng đặt retired kèm retiredAt, gọi lại vẫn 200; nhập thủ công tạo đề active', async () => {
    const m = createMockWriting()
    const { item: created, duplicates } = await m.import.createItem(input())
    expect(created.status).toBe('active')
    expect(duplicates).toEqual([])
    const retired = await m.import.retireItem(created.itemId)
    expect(retired).toMatchObject({ status: 'retired' })
    expect(retired.retiredAt).not.toBeNull()
    expect((await m.import.retireItem(created.itemId)).retiredAt).toBe(retired.retiredAt)
    expect((await m.import.getItem(created.itemId)).status).toBe('retired')
  })

  it('nhập thủ công đề giống đề có sẵn: trả duplicates (không tính chính đề vừa tạo)', async () => {
    const m = createMockWriting()
    const seed = adminData.seedItems[1]!
    const { item, duplicates } = await m.import.createItem(input({ text: seed.text }))
    expect(duplicates.map((d) => d.itemId)).toContain(seed.itemId)
    expect(duplicates.map((d) => d.itemId)).not.toContain(item.itemId)
  })

  it('options và dải job từ kho giả', async () => {
    const m = createMockWriting()
    expect((await m.catalog.getOptions()).topics).toHaveLength(7)
    const job = await ready(m)
    expect((await m.catalog.listJobs()).map((j) => j.jobId)).toEqual([job.jobId])
    await m.import.save(job.jobId)
    expect(await m.catalog.listJobs()).toEqual([])
  })

  it('kho lưu vào storage và đọc lại được; reset về dữ liệu mẫu', async () => {
    const mem = new Map<string, string>()
    const storage: StorageLike = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) }
    const a = createMockWriting({ storage })
    const { item: created } = await a.import.createItem(input())
    const b = createMockWriting({ storage })
    expect((await b.import.getItem(created.itemId)).text).toBe(created.text)
    b.reset()
    expect((await b.catalog.listItems(query())).total).toBe(adminData.seedItems.length)
  })
})
