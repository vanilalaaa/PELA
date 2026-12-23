import { ApiRequestError, toApiRequestError, toNetworkError, type PelaClient } from '@pela/api-contract'
import { uploadContentType, type FileUploader } from '@/core/application/fileUploader'
import { sendRequired } from './send'

/**
 * Hiện thực `FileUploader`: xin URL ký qua `POST /admin/uploads` (openapi, API-34: `{purpose, filename, contentType, bytes}` →
 * `{bucket, path, uploadUrl, expiresAt}`), rồi `PUT` thẳng lên URL đó; `path` là `objectPath` gửi kèm khi tạo job. `putFetch` để
 * test; mặc định là `fetch` của trình duyệt (luật oxlint cho phép `fetch` trong thư mục này).
 */
export function createSignedFileUploader(client: PelaClient, putFetch: typeof fetch = (input, init) => fetch(input, init)): FileUploader {
  return {
    async upload(file, purpose) {
      // Trình duyệt không biết loại tệp (vd. .docx trên một số máy) thì suy từ đuôi; không suy được thì không gửi (backend sẽ 422).
      const contentType = uploadContentType(file.name, file.type)
      if (!contentType) throw new ApiRequestError(422, 'UNSUPPORTED_FILE_TYPE', 'Unsupported file type')
      const signed = await sendRequired(() => client.POST('/admin/uploads', { body: { purpose, filename: file.name, contentType, bytes: file.size } }))
      let response: Response
      try {
        response = await putFetch(signed.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
      } catch (cause) {
        throw toNetworkError(cause)
      }
      if (!response.ok) throw toApiRequestError(response.status, null, response.headers)
      return { objectPath: signed.path, fileName: file.name }
    },
  }
}
