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
    const { api, putFetch, uploader } = setup(json({ uploadUrl: 'https://storage.test/u?sig=1', objectPath: 'imports/x/de.txt', expiresAt: '2026-12-02T00:00:00Z' }))
    await expect(uploader.upload(file, 'writing_import')).resolves.toEqual({ objectPath: 'imports/x/de.txt', fileName: 'de.txt' })
    const req = api.mock.calls[0]![0]
    expect(req.url).toBe('http://api.test/v1/admin/uploads')
    expect(await req.json()).toEqual({ fileName: 'de.txt', contentType: 'text/plain', size: 5, purpose: 'writing_import' })
    expect(putFetch).toHaveBeenCalledWith('https://storage.test/u?sig=1', expect.objectContaining({ method: 'PUT', body: file }))
  })

  it('tệp không rõ loại thì gửi application/octet-stream', async () => {
    const { api, uploader } = setup(json({ uploadUrl: 'https://s.test/u', objectPath: 'p', expiresAt: 'x' }))
    await uploader.upload(new File(['x'], 'de.docx'), 'writing_import')
    expect((await api.mock.calls[0]![0].json()).contentType).toBe('application/octet-stream')
  })

  it('lỗi từ API (422) giữ nguyên mã lỗi, không PUT', async () => {
    const { putFetch, uploader } = setup(json({ error: { code: 'UNSUPPORTED_FILE_TYPE', message: 'x' } }, 422))
    await expect(uploader.upload(file, 'writing_import')).rejects.toMatchObject({ status: 422, code: 'UNSUPPORTED_FILE_TYPE' })
    expect(putFetch).not.toHaveBeenCalled()
  })

  it('PUT lỗi HTTP thành ApiRequestError theo status', async () => {
    const { uploader } = setup(json({ uploadUrl: 'https://s.test/u', objectPath: 'p', expiresAt: 'x' }), new Response(null, { status: 403 }))
    await expect(uploader.upload(file, 'writing_import')).rejects.toMatchObject({ status: 403 })
  })

  it('PUT mất mạng thành lỗi mạng (status 0)', async () => {
    const { uploader } = setup(json({ uploadUrl: 'https://s.test/u', objectPath: 'p', expiresAt: 'x' }), new TypeError('Failed to fetch'))
    const error = await uploader.upload(file, 'writing_import').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiRequestError)
    expect((error as ApiRequestError).status).toBe(0)
  })
})
