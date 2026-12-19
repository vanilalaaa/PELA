/**
 * Định dạng tệp nhập đề Writing (UC-19): MỘT hằng số duy nhất, dùng cho ô chọn tệp, kiểm tra phía client và server giả.
 * `.doc` chưa được hỗ trợ cho tới khi Văn trả lời (API-34).
 */
export const WRITING_IMPORT_EXTENSIONS = ['.docx', '.txt', '.pdf'] as const

/** Giá trị cho thuộc tính `accept` của ô chọn tệp. */
export const WRITING_IMPORT_ACCEPT = WRITING_IMPORT_EXTENSIONS.join(',')

export const isWritingImportFileName = (name: string) => {
  const lower = name.toLowerCase()
  return WRITING_IMPORT_EXTENSIONS.some((ext) => lower.endsWith(ext))
}
