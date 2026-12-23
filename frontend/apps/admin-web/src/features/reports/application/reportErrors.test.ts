import { ApiRequestError } from '@pela/api-contract'
import { describe, expect, it } from 'vitest'
import { isStaleConflict, mapReportError } from './reportErrors'

const err = (status: number, code: string) => new ApiRequestError(status, code, code)

describe('mapReportError', () => {
  it('phân loại theo mã HTTP và mã lỗi', () => {
    expect(mapReportError(err(0, 'NETWORK')).kind).toBe('network')
    expect(mapReportError(err(404, 'REPORT_NOT_FOUND')).kind).toBe('notFound')
    expect(mapReportError(err(409, 'ACCOUNT_ALREADY_SUSPENDED')).kind).toBe('targetAlreadySuspended')
    expect(mapReportError(err(409, 'ACCOUNT_PENDING_DELETION')).kind).toBe('targetPendingDeletion')
    expect(mapReportError(err(409, 'REPORT_ALREADY_CLOSED')).kind).toBe('alreadyClosed')
    expect(mapReportError(err(409, 'REPORTED_USER_DELETED')).kind).toBe('targetDeleted')
    expect(isStaleConflict(mapReportError(err(409, 'REPORTED_USER_DELETED')))).toBe(true)
    expect(mapReportError(err(404, 'APP_REPORT_NOT_FOUND')).kind).toBe('notFound')
    expect(mapReportError(err(409, 'OTHER')).kind).toBe('conflict')
    expect(mapReportError(err(422, 'VALIDATION_FAILED')).kind).toBe('invalid')
    expect(mapReportError(err(403, 'FORBIDDEN')).kind).toBe('forbidden')
    expect(mapReportError(err(429, 'X')).kind).toBe('rateLimited')
    expect(mapReportError(err(503, 'X')).kind).toBe('server')
    expect(mapReportError(new Error('x')).kind).toBe('unknown')
  })

  it('409 do trạng thái đổi giữa chừng là xung đột cũ (tải lại report)', () => {
    expect(isStaleConflict(mapReportError(err(409, 'ACCOUNT_ALREADY_SUSPENDED')))).toBe(true)
    expect(isStaleConflict(mapReportError(err(409, 'REPORT_ALREADY_CLOSED')))).toBe(true)
    expect(isStaleConflict(mapReportError(err(409, 'OTHER')))).toBe(false)
    expect(isStaleConflict(mapReportError(err(500, 'X')))).toBe(false)
  })
})
