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
  /** `purpose` cho server biết thư mục/giới hạn áp dụng (vd. `writing_import`). */
  upload(file: File, purpose: string): Promise<UploadedFile>
}
