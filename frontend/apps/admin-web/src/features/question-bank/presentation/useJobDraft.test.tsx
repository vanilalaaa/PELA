import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTOSAVE_MS, useJobDraft } from './useJobDraft'

type Item = { text: string }

function setup(patch: (jobId: string, drafts: Item[]) => Promise<{ items: Item[] }>) {
  const qc = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return renderHook(() => useJobDraft<Item, { items: Item[] }>({ jobId: 'j1', initial: [{ text: 'a' }], jobKey: ['job', 'j1'], patch }), { wrapper })
}

describe('useJobDraft.discardPending (409 IMPORT_PREVIEW_CHANGED)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('hủy lần tự lưu đang chờ: quá 800 ms không gửi; chữ trên thẻ giữ nguyên và vẫn là chưa lưu (rời trang vẫn hỏi)', async () => {
    const patch = vi.fn(async (_: string, drafts: Item[]) => ({ items: drafts }))
    const { result } = setup(patch)
    act(() => result.current.update([{ text: 'a edited' }]))
    act(() => result.current.discardPending())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 3)
    })
    expect(patch).not.toHaveBeenCalled()
    expect(result.current.drafts).toEqual([{ text: 'a edited' }])
    expect(result.current.hasUnsaved).toBe(true)
  })

  it('yêu cầu đang chạy lúc hủy: không gửi thêm lần nào, vẫn là chưa lưu; reset về bản server thì sạch', async () => {
    let finish: (() => void) | undefined
    const patch = vi.fn((_: string, drafts: Item[]) => new Promise<{ items: Item[] }>((resolve) => (finish = () => resolve({ items: drafts }))))
    const { result } = setup(patch)
    act(() => result.current.update([{ text: 'first' }]))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_MS)
    })
    expect(patch).toHaveBeenCalledTimes(1)
    // Gõ tiếp khi yêu cầu đầu chưa xong, rồi bản trên server đổi ở nơi khác.
    act(() => result.current.update([{ text: 'second' }]))
    act(() => result.current.discardPending())
    await act(async () => {
      finish!()
      await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 3)
    })
    expect(patch).toHaveBeenCalledTimes(1)
    expect(result.current.drafts).toEqual([{ text: 'second' }])
    expect(result.current.hasUnsaved).toBe(true)

    act(() => result.current.reset([{ text: 'server' }]))
    expect(result.current.hasUnsaved).toBe(false)
  })

  it('sau khi khóa: sửa tiếp (vd. xác nhận Xóa thẻ) không hẹn tự lưu, flush trả false và không gửi; reset thì gửi lại được', async () => {
    const patch = vi.fn(async (_: string, drafts: Item[]) => ({ items: drafts }))
    const { result } = setup(patch)
    act(() => result.current.discardPending())
    act(() => result.current.update([]))
    let flushed: boolean | undefined
    await act(async () => {
      flushed = await result.current.flush()
      await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 3)
    })
    expect(flushed).toBe(false)
    expect(patch).not.toHaveBeenCalled()
    expect(result.current.drafts).toEqual([])
    expect(result.current.hasUnsaved).toBe(true)

    act(() => result.current.reset([{ text: 'server' }]))
    act(() => result.current.update([{ text: 'after reload' }]))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_MS)
    })
    expect(patch).toHaveBeenCalledTimes(1)
  })

  it('bị khóa đúng lúc flush đang chờ một PATCH: flush trả false, người gọi không đi tiếp', async () => {
    let finish: (() => void) | undefined
    const patch = vi.fn((_: string, drafts: Item[]) => new Promise<{ items: Item[] }>((resolve) => (finish = () => resolve({ items: drafts }))))
    const { result } = setup(patch)
    act(() => result.current.update([{ text: 'typed' }]))
    let flushed: boolean | undefined
    let pending: Promise<void> | undefined
    act(() => {
      pending = result.current.flush().then((ok) => void (flushed = ok))
    })
    expect(patch).toHaveBeenCalledTimes(1)
    // Xử lý lại trả 409 trong lúc PATCH của flush đang chạy.
    act(() => result.current.discardPending())
    await act(async () => {
      finish!()
      await pending
    })
    expect(flushed).toBe(false)
    expect(patch).toHaveBeenCalledTimes(1)
  })
})
