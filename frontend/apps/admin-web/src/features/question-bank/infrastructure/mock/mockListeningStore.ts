import adminData from '@pela/fixtures/mock/listening-admin.json'
import sampleCsv from '@pela/fixtures/mock/listening-import.csv?raw'
import { parseListeningCsv, type ListeningClipDraft } from '@pela/domain'
import type { Schemas } from '@pela/api-contract'
import { beepDataUri } from './wav'

/** Kho trong bộ nhớ của server giả (mock): job nhập, bài nghe đã lưu; có thể lưu vào localStorage để sống qua lần tải lại trang. */

export interface StoredAudio {
  fingerprint: string
  durationSec: number
  audioUrl: string
  ttsModel: string
  /** `ready` đã có audio; `failed` lần tạo gần nhất lỗi (audio cũ, nếu có, vẫn giữ). Không có `generating`: backend tạo đồng bộ (API-39). */
  state: 'ready' | 'failed'
  error: string | null
}

export interface StoredJobClip {
  draft: ListeningClipDraft
  audio: StoredAudio | null
  savedClipId: string | null
}

export interface StoredJob {
  jobId: string
  createdAtMs: number
  /** Lỗi cả file khiến job `failed` (vd. WRONG_COLUMNS). */
  failure: string | null
  /** Trạng thái chốt sau khi người dùng thao tác. */
  final: 'saved' | 'cancelled' | null
  finishedAtMs: number | null
  attempts: number
  clips: StoredJobClip[]
  /** Lỗi của bước đọc CSV (mã CLIP_FIELD_MISMATCH…), giữ cho tới khi xử lý lại. */
  parseIssues: { clipIndex: number | null; row: number | null; column: string | null; code: string }[]
}

export type SavedClipDto = Schemas['AdminListeningClip']
export interface StoredSavedClip {
  dto: SavedClipDto
  createdAtMs: number
}

export interface MockData {
  seq: number
  jobs: Record<string, StoredJob>
  saved: Record<string, StoredSavedClip>
  /** audioToken → audio nghe thử của bài đã lưu. */
  tokens: Record<string, { audioUrl: string; durationSec: number; fingerprint: string }>
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const KEY = 'pela.admin.mock.listening.v1'
const DAY = 86_400_000

/** Dấu vân tay nội dung (lời thoại + giọng + cấp): FNV-1a 32 bit. Server giả quyết `audio.current`; client không tự so. */
export function fingerprintOf(draft: Pick<ListeningClipDraft, 'lines' | 'voices' | 'cefrLevel'>): string {
  const speakers = [...new Set(draft.lines.map((l) => l.speaker.trim()))]
  const text = JSON.stringify([draft.cefrLevel.trim(), draft.lines.map((l) => [l.speaker.trim(), l.en.trim()]), speakers.map((s) => [s, (draft.voices[s] ?? '').trim()])])
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export const uuid = (kind: 'job' | 'clip' | 'question', n: number) => {
  const prefix = { job: 'e0b00000', clip: 'c1c00000', question: '9b900000' }[kind]
  return `${prefix}-0000-4000-8000-${String(n).padStart(12, '0')}`
}

function seedData(nowMs: number): MockData {
  const data: MockData = { seq: 1000, jobs: {}, saved: {}, tokens: {} }
  // Hai bài nghe của dev seed: chưa có audio (audio_url = pending://, voice_config rỗng).
  adminData.seedClips.forEach((c, i) => {
    data.saved[c.clipId] = { dto: structuredClone(c) as unknown as SavedClipDto, createdAtMs: nowMs - (30 - i) * DAY }
  })
  // Các bài nghe mẫu từ CSV: đã lưu, có audio.
  const { clips } = parseListeningCsv(sampleCsv)
  const orders = new Map<string, number>()
  for (const c of adminData.seedClips) orders.set(`${c.topic}|${c.cefrLevel}`, Math.max(orders.get(`${c.topic}|${c.cefrLevel}`) ?? 0, c.orderIndex))
  clips.slice(0, adminData.savedFromSampleCsv + 1).forEach((draft, i) => {
    const group = `${draft.topic}|${draft.cefrLevel}`
    const order = (orders.get(group) ?? 0) + 1
    orders.set(group, order)
    const clipId = uuid('clip', i + 1)
    const retired = i === adminData.savedFromSampleCsv
    const duration = Math.max(2, Math.ceil(draft.lines.reduce((n, l) => n + l.en.length, 0) / 14))
    data.saved[clipId] = {
      createdAtMs: nowMs - (20 - i) * DAY,
      dto: {
        clipId,
        title: draft.title,
        topic: draft.topic,
        cefrLevel: draft.cefrLevel as SavedClipDto['cefrLevel'],
        orderIndex: order,
        status: retired ? 'retired' : 'published',
        durationSec: duration,
        ttsModel: adminData.ttsModel,
        voices: { ...draft.voices },
        lines: draft.lines.map((l) => ({ row: null, speaker: l.speaker, en: l.en, vi: l.vi })),
        questions: draft.questions.map((q, qi) => ({
          questionId: uuid('question', (i + 1) * 100 + qi),
          type: q.type as 'choose_heard',
          text: q.text,
          options: q.options,
          answer: q.answer as 'A',
          explanation: q.explanation,
          evidenceLine: q.evidenceLine ?? null,
          status: retired ? 'retired' : 'active',
        })),
        audioUrl: beepDataUri(),
        audioFingerprint: fingerprintOf(draft),
        retiredAt: retired ? new Date(nowMs - 2 * DAY).toISOString() : null,
      },
    }
  })
  return data
}

export interface MockStore {
  data: MockData
  save(): void
  reset(): void
}

export function createMockStore(opts: { storage?: StorageLike | null; now?: () => number } = {}): MockStore {
  const now = opts.now ?? Date.now
  const storage = opts.storage ?? null
  let data: MockData | null = null
  if (storage) {
    try {
      const raw = storage.getItem(KEY)
      if (raw) data = JSON.parse(raw) as MockData
    } catch {
      data = null
    }
  }
  const store: MockStore = {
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
