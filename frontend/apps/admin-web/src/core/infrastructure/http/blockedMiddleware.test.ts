import { describe, expect, it, vi } from 'vitest'
import { createBlockedMiddleware } from './blockedMiddleware'

const res = (status: number, code?: string) =>
  new Response(JSON.stringify(code ? { error: { code, message: 'x' } } : {}), { status, headers: { 'Content-Type': 'application/json' } })

async function run(response: Response, schemaPath = '/admin/me') {
  const onBlocked = vi.fn()
  const mw = createBlockedMiddleware(onBlocked)
  const out = await (mw.onResponse as (c: never) => Promise<unknown>)({ response, schemaPath, request: new Request('http://x/'), id: '1' } as never)
  return { onBlocked, out }
}

describe('createBlockedMiddleware', () => {
  it('ADMIN_REQUIRED → notAdmin', async () => {
    expect((await run(res(403, 'ADMIN_REQUIRED'))).onBlocked).toHaveBeenCalledWith('notAdmin')
  })
  it('ACCOUNT_SUSPENDED và ACCOUNT_PENDING_DELETION → inactive', async () => {
    for (const code of ['ACCOUNT_SUSPENDED', 'ACCOUNT_PENDING_DELETION']) {
      expect((await run(res(403, code))).onBlocked).toHaveBeenCalledWith('inactive')
    }
  })
  it('403 mã khác, status khác, body rỗng thì không làm gì', async () => {
    for (const r of [res(403, 'FORBIDDEN'), res(401, 'ADMIN_REQUIRED'), res(500), new Response('không phải json', { status: 403 })]) {
      expect((await run(r)).onBlocked).not.toHaveBeenCalled()
    }
  })
  it('bỏ qua /auth/login (403 của form đăng nhập)', async () => {
    expect((await run(res(403, 'ACCOUNT_SUSPENDED'), '/auth/login')).onBlocked).not.toHaveBeenCalled()
  })
  it('không tiêu thụ body: người gọi vẫn đọc được lỗi', async () => {
    const response = res(403, 'ADMIN_REQUIRED')
    await run(response)
    expect(response.bodyUsed).toBe(false)
  })
})
