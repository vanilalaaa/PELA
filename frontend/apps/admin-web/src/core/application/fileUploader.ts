/**
 * Port tải tệp lên kho lưu trữ trước khi tạo job nhập (UC-19). Tệp không đi qua máy chủ API: client xin signed URL,
 * tải thẳng lên Storage, rồi gửi `objectPath` cho `POST /admin/imports`.
 */
export interface UploadedFile {
  /** Đường dẫn đối tượng trong Storage, gửi kèm khi tạo job. */
  objectPath: string
  fileName: string
}

export interface FileUploader {
  /** `purpose` theo openapi `POST /admin/uploads` (`writing_file` cho tệp đề Writing). */
  upload(file: File, purpose: 'writing_file'): Promise<UploadedFile>
}

/** Loại tệp backend nhận cho `writing_file` (PDF, DOCX, text/plain), theo đuôi. */
const TYPE_BY_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain',
}

/**
 * `contentType` gửi khi xin URL tải lên: dùng loại trình duyệt báo; trình duyệt không biết (rỗng hoặc
 * `application/octet-stream`, backend sẽ trả 422) thì suy từ đuôi tệp. Đuôi không hỗ trợ thì null: không gửi.
 */
export function uploadContentType(fileName: string, browserType: string): string | null {
  const type = browserType.trim().toLowerCase()
  if (type && type !== 'application/octet-stream') return type
  const lower = fileName.trim().toLowerCase()
  const ext = Object.keys(TYPE_BY_EXTENSION).find((e) => lower.endsWith(e))
  return ext ? TYPE_BY_EXTENSION[ext]! : null
}
