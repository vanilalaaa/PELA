import { ApiRequestError, createPelaClient } from '@pela/api-contract'
import { describe, expect, it, vi } from 'vitest'
import { createSignedFileUploader } from './signedUpload'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const file = new File(['hello'], 'de.txt', { type: 'text/plain' })

function setup(apiResponse: Response | Error, put: Response | Error = new Response(null, { status: 200 })) {
  const api = vi.fn(async (_req: Request) => {
    if (apiResponse instanceof Error) throw apiResponse
    return apiResponse.clone()
  })
  const putFetch = vi.fn(async (_url: unknown, _init?: RequestInit) => {
    if (put instanceof Error) throw put
    return put
  })
  const client = createPelaClient('http://api.test/v1', [], { fetch: api as unknown as typeof fetch })
  return { api, putFetch, uploader: createSignedFileUploader(client, putFetch as unknown as typeof fetch) }
}

describe('createSignedFileUploader', () => {
  it('xin signed URL rồi PUT tệp lên đúng URL, trả objectPath', async () => {
    const { api, putFetch, uploader } = setup(json({ bucket: 'imports', path: 'uploads/writing_file/a/de.txt', uploadUrl: 'https://storage.test/u?sig=1', expiresAt: '2026-12-02T00:00:00Z' }))
    await expect(uploader.upload(file, 'writing_file')).resolves.toEqual({ objectPath: 'uploads/writing_file/a/de.txt', fileName: 'de.txt' })
    const req = api.mock.calls[0]![0]
    expect(req.url).toBe('http://api.test/v1/admin/uploads')
    expect(await req.json()).toEqual({ purpose: 'writing_file', filename: 'de.txt', contentType: 'text/plain', bytes: 5 })
    expect(putFetch).toHaveBeenCalledWith('https://storage.test/u?sig=1', expect.objectContaining({ method: 'PUT', body: file }))
  })

  it('trình duyệt không biết loại tệp (.docx): suy từ đuôi, gửi và PUT đúng loại', async () => {
    const { api, putFetch, uploader } = setup(json({ bucket: 'imports', path: 'p', uploadUrl: 'https://s.test/u', expiresAt: 'x' }))
    await uploader.upload(new File(['x'], 'de.docx'), 'writing_file')
    const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    expect((await api.mock.calls[0]![0].json()).contentType).toBe(docx)
    expect(putFetch.mock.calls[0]![1]).toMatchObject({ headers: { 'Content-Type': docx } })
  })

  it('đuôi không hỗ trợ và trình duyệt không biết loại: lỗi UNSUPPORTED_FILE_TYPE, không gọi server', async () => {
    const { api, putFetch, uploader } = setup(json({}))
    await expect(uploader.upload(new File(['x'], 'de.doc', { type: 'application/octet-stream' }), 'writing_file')).rejects.toMatchObject({ code: 'UNSUPPORTED_FILE_TYPE' })
    expect(api).not.toHaveBeenCalled()
    expect(putFetch).not.toHaveBeenCalled()
  })

  it('lỗi từ API (422) giữ nguyên mã lỗi, không PUT', async () => {
    const { putFetch, uploader } = setup(json({ error: { code: 'UNSUPPORTED_FILE_TYPE', message: 'x' } }, 422))
    await expect(uploader.upload(file, 'writing_file')).rejects.toMatchObject({ status: 422, code: 'UNSUPPORTED_FILE_TYPE' })
    expect(putFetch).not.toHaveBeenCalled()
  })

  it('PUT lỗi HTTP thành ApiRequestError theo status', async () => {
    const { uploader } = setup(json({ bucket: 'imports', path: 'p', uploadUrl: 'https://s.test/u', expiresAt: 'x' }), new Response(null, { status: 403 }))
    await expect(uploader.upload(file, 'writing_file')).rejects.toMatchObject({ status: 403 })
  })

  it('PUT mất mạng thành lỗi mạng (status 0)', async () => {
    const { uploader } = setup(json({ bucket: 'imports', path: 'p', uploadUrl: 'https://s.test/u', expiresAt: 'x' }), new TypeError('Failed to fetch'))
    const error = await uploader.upload(file, 'writing_file').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiRequestError)
    expect((error as ApiRequestError).status).toBe(0)
  })
})
