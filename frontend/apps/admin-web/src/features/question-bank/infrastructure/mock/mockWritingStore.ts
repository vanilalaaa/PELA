import adminData from '@pela/fixtures/mock/writing-admin.json'
import type { StorageLike } from './mockListeningStore'

/** Kho trong bộ nhớ của server giả Writing: job nhập và đề đã lưu; có thể lưu vào localStorage để sống qua lần tải lại trang. */

/** Một thẻ đề trong kho giả (đủ trường, không null); server giả đổi sang `WritingImportItem` của openapi khi trả. */
export interface StoredItem {
  text: string
  scoringNote: string
  noteSource: 'file' | 'ai'
  minWords: number
  maxWords: number
  topic: string
  cefrLevel: string
  questionType: string
  duplicates: { itemId: string; similarity: number }[]
}

/** Đề đã lưu trong kho giả; server giả đổi sang `QuestionBankItemDetail` / dòng danh sách của openapi khi trả. */
export interface StoredPrompt {
  itemId: string
  text: string
  scoringNote: string
  topic: string
  cefrLevel: string
  questionType: string
  minWords: number
  maxWords: number
  status: 'active' | 'retired'
  createdAt: string
  retiredAt: string | null
}

export interface StoredWritingJob {
  jobId: string
  createdAtMs: number
  fileName: string
  /** Mã lỗi cả file khiến job `failed` (vd. EXTRACTION_FAILED). */
  failure: string | null
  /** Trạng thái chốt sau khi người dùng thao tác. */
  final: 'saved' | 'cancelled' | null
  finishedAtMs: number | null
  attempts: number
  items: StoredItem[]
  /** Kết quả trích gốc của từng thẻ (cùng vị trí với `items`), dùng cho "Xử lý lại". */
  originals: StoredItem[]
  /** Số lần lưu đầu còn bị lỗi embedding (mô phỏng dịch vụ AI chập chờn). */
  embedFailLeft: number
  /** Số lần lưu đầu còn bị 409 IMPORT_PREVIEW_CHANGED (mốc `previewchanged`). */
  previewChangedLeft?: number
  /**
   * Mốc `dupcheckfail`: nội dung các thẻ đã kiểm trùng xong (như embedding đã có ở backend). Thẻ đổi nội dung thì coi như chưa
   * kiểm. Không có trường này = mọi thẻ đã kiểm.
   */
  checkedTexts?: string[]
  /** Mốc `aiquota` / `ailimited`: job đứng ở `queued` chờ dịch vụ AI, `error` là mã chờ (openapi). */
  waitingAi?: string
  savedItemIds: string[]
}

export interface StoredWritingItem {
  dto: StoredPrompt
  createdAtMs: number
}

export interface MockWritingData {
  seq: number
  jobs: Record<string, StoredWritingJob>
  saved: Record<string, StoredWritingItem>
}

const KEY = 'pela.admin.mock.writing.v2'
const DAY = 86_400_000

export const writingUuid = (kind: 'job' | 'item', n: number) => `${kind === 'job' ? 'e1b00000' : 'd1d00000'}-0000-4000-8000-${String(n).padStart(12, '0')}`

function seedData(nowMs: number): MockWritingData {
  const data: MockWritingData = { seq: 1000, jobs: {}, saved: {} }
  for (const s of adminData.seedItems) {
    data.saved[s.itemId] = {
      createdAtMs: nowMs - s.daysAgo * DAY,
      dto: {
        itemId: s.itemId,
        text: s.text,
        scoringNote: s.scoringNote,
        topic: s.topic,
        cefrLevel: s.cefrLevel,
        questionType: s.questionType,
        minWords: s.minWords,
        maxWords: s.maxWords,
        status: s.status as 'active' | 'retired',
        createdAt: new Date(nowMs - s.daysAgo * DAY).toISOString(),
        retiredAt: s.status === 'retired' ? new Date(nowMs - (s.daysAgo - 3) * DAY).toISOString() : null,
      },
    }
  }
  return data
}

export interface MockWritingStore {
  data: MockWritingData
  save(): void
  reset(): void
}

export function createMockWritingStore(opts: { storage?: StorageLike | null; now?: () => number } = {}): MockWritingStore {
  const now = opts.now ?? Date.now
  const storage = opts.storage ?? null
  let data: MockWritingData | null = null
  if (storage) {
    try {
      const raw = storage.getItem(KEY)
      if (raw) data = JSON.parse(raw) as MockWritingData
    } catch {
      data = null
    }
  }
  const store: MockWritingStore = {
    data: data ?? seedData(now()),
    save() {
      try {
        storage?.setItem(KEY, JSON.stringify(store.data))
      } catch {
        // đầy bộ nhớ hoặc bị chặn: mock vẫn chạy trong phiên này
      }
    },
    reset() {
      store.data = seedData(now())
      store.save()
    },
  }
  return store
}
