import { ApiRequestError } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import { mapLearnerError } from './learnerErrors'

const e = (status: number, code = 'X') => new ApiRequestError(status, code, code)

describe('mapLearnerError', () => {
  it.each([
    [0, 'network'],
    [404, 'notFound'],
    [409, 'alreadyPendingDeletion'],
    [422, 'invalid'],
    [403, 'forbidden'],
    [429, 'rateLimited'],
    [500, 'server'],
    [503, 'server'],
    [400, 'unknown'],
  ])('HTTP %s → %s', (status, kind) => expect(mapLearnerError(e(status))).toEqual({ kind }))
  it('lỗi không phải ApiRequestError → unknown', () => expect(mapLearnerError(new Error('x'))).toEqual({ kind: 'unknown' }))
})
