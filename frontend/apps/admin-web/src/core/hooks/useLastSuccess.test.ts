import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useLastSuccess } from './useLastSuccess'

describe('useLastSuccess', () => {
  it('giữ kết quả thành công gần nhất khi lần tải sau lỗi (không còn dữ liệu)', () => {
    const first = { v: 1 }
    const { result, rerender } = renderHook(({ data, at, ph }) => useLastSuccess(data, at, ph), {
      initialProps: { data: undefined as { v: number } | undefined, at: 0, ph: false },
    })
    expect(result.current).toEqual({ data: undefined, at: 0 })
    rerender({ data: first, at: 10, ph: false })
    expect(result.current).toEqual({ data: first, at: 10 })
    rerender({ data: first, at: 0, ph: true })
    expect(result.current).toEqual({ data: first, at: 10 })
    rerender({ data: undefined, at: 0, ph: false })
    expect(result.current).toEqual({ data: first, at: 10 })
    const second = { v: 2 }
    rerender({ data: second, at: 20, ph: false })
    expect(result.current).toEqual({ data: second, at: 20 })
  })
})
