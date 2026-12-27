import type {
  AudioPreview,
  ClipAudioPreview,
  ClipUpdate,
  ImportJob,
  ListeningClipDraft,
  ListeningListItem,
  ListeningListQuery,
  ListeningOptions,
  Page,
  SavedClip,
  SaveResult,
} from './types'

/** Nhập, xem trước, tạo audio, lưu và sửa bài nghe (openapi `/admin/imports`, `/admin/listening/clips`; reprocess/cancel theo Bảng 6.13). */
export interface ListeningImportPort {
  uploadImport(file: File): Promise<ImportJob>
  getImport(jobId: string): Promise<ImportJob>
  /** Thay toàn bộ danh sách bài; xóa bài = gửi danh sách không còn bài đó. */
  patchPreview(jobId: string, clips: ListeningClipDraft[]): Promise<ImportJob>
  /** `clipIndex = null`: xử lý lại cả job. */
  reprocess(jobId: string, clipIndex: number | null): Promise<ImportJob>
  cancel(jobId: string): Promise<ImportJob>
  generateAudio(jobId: string, clipIndex: number): Promise<AudioPreview>
  save(jobId: string): Promise<SaveResult>
  downloadTemplate(): Promise<string>
  getClip(clipId: string): Promise<SavedClip>
  updateClip(clipId: string, update: ClipUpdate): Promise<SavedClip>
  /** `cefrLevel`: cấp mới khi đang đổi cấp (giọng đọc theo cấp); bỏ trống = cấp hiện tại của bài. */
  previewClipAudio(clipId: string, voices: Record<string, string>, lines: { speaker: string; en: string; vi: string }[], cefrLevel?: string): Promise<ClipAudioPreview>
  retireClip(clipId: string): Promise<SavedClip>
}

/** Những phần catalog có thể thiếu endpoint: giao diện ẩn phần không có thay vì gọi mock (chế độ API). */
export interface CatalogCapabilities {
  /** API-30: danh sách giọng và giới hạn từ server. */
  options: boolean
  /** API-31: dải job đang chạy. */
  jobs: boolean
  /** API-26: đổi thứ tự bài nghe; cần `orderIndex` ở danh sách (API-77) nên chế độ API chưa bật. */
  reorder: boolean
  /** API-77: thời lượng, trạng thái audio và sắp xếp ở danh sách. */
  listExtras: boolean
  /** Kiểm lại một bài nghe trong bản xem trước (không có trong thiết kế: chỉ mock). */
  clipReprocess: boolean
}

/** Danh sách và thứ tự bài nghe đã lưu (Question Bank, skill=listening). */
export interface ListeningCatalogPort {
  readonly capabilities: CatalogCapabilities
  listClips(query: ListeningListQuery): Promise<Page<ListeningListItem>>
  getOptions(): Promise<ListeningOptions>
  listJobs(): Promise<ImportJob[]>
  /** Gửi thứ tự mới đầy đủ của một nhóm topic + level. */
  reorder(topic: string, cefrLevel: string, clipIds: string[]): Promise<void>
}
