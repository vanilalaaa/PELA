import { describe, expect, it } from 'vitest'
import { ApiRequestError } from '@pela/api-contract'
import { isRetryable, shouldRetry } from './retryPolicy'

describe('retryPolicy', () => {
  it('không retry lỗi 4xx', () => {
    for (const status of [400, 401, 403, 404, 409, 422, 429]) {
      expect(isRetryable(new ApiRequestError(status, 'X', 'x'))).toBe(false)
      expect(shouldRetry(0, new ApiRequestError(status, 'X', 'x'))).toBe(false)
    }
  })
  it('retry lỗi mạng và 5xx đúng một lần', () => {
    for (const e of [new ApiRequestError(0, 'NETWORK', 'x'), new ApiRequestError(500, 'X', 'x'), new ApiRequestError(503, 'X', 'x'), new TypeError('Failed to fetch')]) {
      expect(shouldRetry(0, e)).toBe(true)
      expect(shouldRetry(1, e)).toBe(false)
    }
  })
  it('lỗi lạ khác không retry', () => {
    expect(isRetryable(new Error('boom'))).toBe(false)
    expect(isRetryable('x')).toBe(false)
  })
})
