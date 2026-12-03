import { toApiRequestError, toNetworkError, type Client, type PelaClient } from '@pela/api-contract'
import type { FileUploader } from '@/core/application/fileUploader'
import { sendRequired } from './send'

/**
 * Kiểu TẠM cho `POST /admin/uploads` (API-34): chưa có trong `docs/api/openapi.yaml`. Xóa khi Văn thêm vào openapi
 * và dùng `client` có kiểu thật.
 */
export interface SignedUploadRequestDto {
  fileName: string
  contentType: string
  size: number
  purpose: string
}
export interface SignedUploadDto {
  uploadUrl: string
  objectPath: string
  expiresAt: string
}
interface UploadPaths {
  '/admin/uploads': {
    post: {
      parameters: { query?: never; header?: never; path?: never; cookie?: never }
      requestBody: { content: { 'application/json': SignedUploadRequestDto } }
      responses: { 200: { headers: { [name: string]: unknown }; content: { 'application/json': SignedUploadDto } } }
    }
  }
}

/** Mặc định khi trình duyệt không biết loại tệp (vd. .docx trên một số máy). */
const FALLBACK_TYPE = 'application/octet-stream'

/**
 * Hiện thực `FileUploader`: xin signed URL qua API, rồi `PUT` thẳng lên URL đó. `putFetch` để test; mặc định là `fetch` của
 * trình duyệt (luật oxlint cho phép `fetch` trong thư mục này).
 */
export function createSignedFileUploader(client: PelaClient, putFetch: typeof fetch = (input, init) => fetch(input, init)): FileUploader {
  const api = client as unknown as Client<UploadPaths>
  return {
    async upload(file, purpose) {
      const contentType = file.type || FALLBACK_TYPE
      const signed = await sendRequired(() => api.POST('/admin/uploads', { body: { fileName: file.name, contentType, size: file.size, purpose } }))
      let response: Response
      try {
        response = await putFetch(signed.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
      } catch (cause) {
        throw toNetworkError(cause)
      }
      if (!response.ok) throw toApiRequestError(response.status, null, response.headers)
      return { objectPath: signed.objectPath, fileName: file.name }
    },
  }
}
