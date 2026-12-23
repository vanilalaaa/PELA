import type { FileUploader } from '@/core/application/fileUploader'

/** Tệp "đã tải lên" của mock: server giả đọc lại theo `objectPath`. `text` chỉ có với tệp .txt. */
export interface MockUpload {
  fileName: string
  size: number
  text: string | null
}

export type MockUploadRegistry = Map<string, MockUpload>

/** Admin của phiên mock (dev seed). */
export const MOCK_ADMIN_ID = 'ad000000-0000-4000-8000-000000000001'

/**
 * Bản mock của `FileUploader`: không có Storage, nên không tải gì lên mạng; ghi tệp vào `registry` và cấp `objectPath` giả.
 * Server giả đọc registry khi `POST /admin/imports` (như server thật đọc Storage). Không dùng `fetch`.
 */
export function createMockFileUploader(registry: MockUploadRegistry = new Map()): FileUploader {
  let seq = 0
  return {
    async upload(file, purpose) {
      seq += 1
      // Như server thật: tệp nằm trong `uploads/{purpose}/{adminId}/` (POST /admin/imports kiểm tiền tố này).
      const objectPath = `uploads/${purpose}/${MOCK_ADMIN_ID}/${seq}-${file.name}`
      const text = file.name.toLowerCase().endsWith('.txt') ? await file.text() : null
      registry.set(objectPath, { fileName: file.name, size: file.size, text })
      return { objectPath, fileName: file.name }
    },
  }
}
