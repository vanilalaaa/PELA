import type { FileUploader } from '@/core/application/fileUploader'

/** Tệp "đã tải lên" của mock: server giả đọc lại theo `objectPath`. `text` chỉ có với tệp .txt. */
export interface MockUpload {
  fileName: string
  size: number
  text: string | null
}

export type MockUploadRegistry = Map<string, MockUpload>

/**
 * Bản mock của `FileUploader`: không có Storage, nên không tải gì lên mạng; ghi tệp vào `registry` và cấp `objectPath` giả.
 * Server giả đọc registry khi `POST /admin/imports` (như server thật đọc Storage). Không dùng `fetch`.
 */
export function createMockFileUploader(registry: MockUploadRegistry = new Map()): FileUploader {
  let seq = 0
  return {
    async upload(file, purpose) {
      seq += 1
      const objectPath = `mock/${purpose}/${seq}/${file.name}`
      const text = file.name.toLowerCase().endsWith('.txt') ? await file.text() : null
      registry.set(objectPath, { fileName: file.name, size: file.size, text })
      return { objectPath, fileName: file.name }
    },
  }
}
