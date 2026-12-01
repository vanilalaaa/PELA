import { describe, expect, it } from 'vitest'
import { ApiRequestError } from '@/core/infrastructure/http/ApiRequestError'
import { createQueryClient } from './queryClient'

describe('createQueryClient', () => {
  const defaults = createQueryClient().getDefaultOptions()

  it('tắt refetchOnWindowFocus, không retry mutation', () => {
    expect(defaults.queries?.refetchOnWindowFocus).toBe(false)
    expect(defaults.mutations?.retry).toBe(false)
  })
  it('retry: không với 4xx, một lần với lỗi mạng hoặc 5xx', () => {
    const retry = defaults.queries?.retry as (count: number, error: unknown) => boolean
    expect(retry(0, new ApiRequestError(404, 'NOT_FOUND', 'x'))).toBe(false)
    expect(retry(0, new ApiRequestError(500, 'X', 'x'))).toBe(true)
    expect(retry(1, new ApiRequestError(500, 'X', 'x'))).toBe(false)
    expect(retry(0, new ApiRequestError(0, 'NETWORK', 'x'))).toBe(true)
  })
})
