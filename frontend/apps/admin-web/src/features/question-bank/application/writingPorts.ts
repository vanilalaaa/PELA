import type { Page } from './types'
import type { SavedWritingItem, WritingItemDraft, WritingItemInput, WritingJob, WritingListItem, WritingListQuery, WritingOptions, WritingSaveResult } from './writingTypes'

/** Nhập, xem trước, lưu và sửa đề Writing (API-34…API-37; kiểu DTO tạm ở pendingContracts.ts). */
export interface WritingImportPort {
  /** Tải tệp lên (signed URL) rồi tạo job `writing_file`. */
  uploadImport(file: File): Promise<WritingJob>
  getImport(jobId: string): Promise<WritingJob>
  /** Thay toàn bộ danh sách thẻ; xóa thẻ = gửi danh sách không còn thẻ đó. */
  patchPreview(jobId: string, items: WritingItemDraft[]): Promise<WritingJob>
  /** `itemIndex = null`: xử lý lại cả job (job lỗi). */
  reprocess(jobId: string, itemIndex: number | null): Promise<WritingJob>
  cancel(jobId: string): Promise<WritingJob>
  save(jobId: string): Promise<WritingSaveResult>
  getItem(itemId: string): Promise<SavedWritingItem>
  updateItem(itemId: string, input: WritingItemInput): Promise<SavedWritingItem>
  /** Không hoàn tác; làm hết hạn cache AI của Writing (BR-25). */
  retireItem(itemId: string): Promise<SavedWritingItem>
  /** Nhập thủ công một đề (UC-19 E2; API-37, chỉ có khi `capabilities.manualEntry`). */
  createItem(input: WritingItemInput): Promise<SavedWritingItem>
}

/** Phần catalog có thể thiếu endpoint: giao diện ẩn phần không có (chế độ API). */
export interface WritingCapabilities {
  /** API-30: danh sách topic và giới hạn tệp từ server. */
  options: boolean
  /** API-31: dải job đang chạy. */
  jobs: boolean
  /** API-37: nhập thủ công. */
  manualEntry: boolean
}

/** Danh sách đề đã lưu (Question Bank, skill=writing). */
export interface WritingCatalogPort {
  readonly capabilities: WritingCapabilities
  listItems(query: WritingListQuery): Promise<Page<WritingListItem>>
  getOptions(): Promise<WritingOptions>
  listJobs(): Promise<WritingJob[]>
}
