import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMediaQuery } from './useMediaQuery'

function fakeMatchMedia(initial: boolean) {
  let matches = initial
  const listeners = new Set<() => void>()
  const mql = {
    get matches() {
      return matches
    },
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }
  vi.stubGlobal('matchMedia', vi.fn(() => mql))
  return {
    set(next: boolean) {
      matches = next
      listeners.forEach((l) => l())
    },
    listeners,
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('useMediaQuery', () => {
  it('reads the current match and follows changes', () => {
    const media = fakeMatchMedia(true)
    const { result, unmount } = renderHook(() => useMediaQuery('(max-width: 1366px)'))
    expect(result.current).toBe(true)
    act(() => media.set(false))
    expect(result.current).toBe(false)
    unmount()
    expect(media.listeners.size).toBe(0)
  })

  it('is false when matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined)
    const { result } = renderHook(() => useMediaQuery('(max-width: 1366px)'))
    expect(result.current).toBe(false)
  })
})
