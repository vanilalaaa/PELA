import { describe, expect, it, vi } from 'vitest'
import { createProfileUseCases } from './profileUseCases'
import type { ProfilePort } from './ports'

const port = (): ProfilePort => ({ get: vi.fn(), updateName: vi.fn().mockResolvedValue({ fullName: 'Ha' }), uploadAvatar: vi.fn().mockResolvedValue({ avatarUrl: 'u' }) })

describe('createProfileUseCases', () => {
  it('lưu họ tên đã trim', async () => {
    const p = port()
    await createProfileUseCases(p).saveName('  Ha  ')
    expect(p.updateName).toHaveBeenCalledWith('Ha')
  })
  it('rỗng hoặc quá 100 ký tự thì không gọi server', async () => {
    const p = port()
    const uc = createProfileUseCases(p)
    expect(() => uc.saveName('   ')).toThrow()
    expect(() => uc.saveName('x'.repeat(101))).toThrow()
    expect(p.updateName).not.toHaveBeenCalled()
  })
  it('đổi ảnh chuyển nguyên file cho server, không kiểm dung lượng ở client', async () => {
    const p = port()
    const file = new Blob(['x'], { type: 'image/png' })
    await createProfileUseCases(p).changeAvatar(file)
    expect(p.uploadAvatar).toHaveBeenCalledWith(file)
  })
})
