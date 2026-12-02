import { describe, expect, it, vi } from 'vitest'
import { createLocalStorageTokenStore, SESSION_STORAGE_KEY, watchSessionStorage } from './localStorageTokenStore'

const T = { accessToken: 'a1', refreshToken: 'r1' }

function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  }
}

describe('createLocalStorageTokenStore', () => {
  it('lưu, đọc, xóa', async () => {
    const s = createLocalStorageTokenStore(memoryStorage())
    expect(await s.get()).toBeNull()
    await s.set(T)
    expect(await s.get()).toEqual(T)
    await s.clear()
    expect(await s.get()).toBeNull()
  })

  it('luôn đọc lại từ storage: hai store (hai tab) thấy cùng giá trị ngay khi một bên ghi', async () => {
    const storage = memoryStorage()
    const tabA = createLocalStorageTokenStore(storage)
    const tabB = createLocalStorageTokenStore(storage)
    await tabA.set(T)
    expect(await tabB.get()).toEqual(T)
    await tabA.set({ accessToken: 'a2', refreshToken: 'r2' })
    expect(await tabB.get()).toEqual({ accessToken: 'a2', refreshToken: 'r2' })
  })

  it('dữ liệu hỏng hoặc thiếu trường → null', async () => {
    const storage = memoryStorage()
    const s = createLocalStorageTokenStore(storage)
    for (const bad of ['{', 'null', '"x"', JSON.stringify({ accessToken: 'a' }), JSON.stringify({ accessToken: 1, refreshToken: 2 })]) {
      storage.raw.set(SESSION_STORAGE_KEY, bad)
      expect(await s.get()).toBeNull()
    }
  })

  it('storage ném lỗi khi đọc/xóa thì không vỡ', async () => {
    const boom = () => {
      throw new Error('blocked')
    }
    const s = createLocalStorageTokenStore({ getItem: boom, setItem: boom, removeItem: boom })
    expect(await s.get()).toBeNull()
    await expect(s.clear()).resolves.toBeUndefined()
  })
})

describe('watchSessionStorage', () => {
  const fire = (init: StorageEventInit) => window.dispatchEvent(new StorageEvent('storage', init))

  it('tab khác xóa phiên → báo null; đổi phiên → báo token mới', () => {
    const onChange = vi.fn()
    const stop = watchSessionStorage(onChange)
    fire({ key: SESSION_STORAGE_KEY, newValue: null })
    expect(onChange).toHaveBeenLastCalledWith(null)
    fire({ key: SESSION_STORAGE_KEY, newValue: JSON.stringify(T) })
    expect(onChange).toHaveBeenLastCalledWith(T)
    stop()
  })
  it('storage bị xóa sạch (key = null) → báo null; khóa khác bị bỏ qua', () => {
    const onChange = vi.fn()
    const stop = watchSessionStorage(onChange)
    fire({ key: 'khac', newValue: null })
    expect(onChange).not.toHaveBeenCalled()
    fire({ key: null })
    expect(onChange).toHaveBeenCalledWith(null)
    stop()
  })
  it('hủy đăng ký thì không báo nữa', () => {
    const onChange = vi.fn()
    watchSessionStorage(onChange)()
    fire({ key: SESSION_STORAGE_KEY, newValue: null })
    expect(onChange).not.toHaveBeenCalled()
  })
})
