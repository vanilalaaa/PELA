import type { FileUploader } from '@/core/application/fileUploader'

/**
 * Bản mock của `FileUploader`: không có Storage, nên không tải gì lên; chỉ cấp `objectPath` giả theo tên tệp để
 * `POST /admin/imports` của server giả biết tên tệp. Không dùng `fetch`.
 */
export function createMockFileUploader(): FileUploader {
  return {
    async upload(file, purpose) {
      return { objectPath: `mock/${purpose}/${file.name}`, fileName: file.name }
    },
  }
}
