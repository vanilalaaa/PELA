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
