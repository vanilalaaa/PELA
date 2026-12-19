import { describe, expect, it } from 'vitest'
import { SUSPEND_REASON_MAX, validateSuspend, type SuspendForm } from './suspension'

const form = (patch: Partial<SuspendForm> = {}): SuspendForm => ({ duration: '7', customDays: '', reason: 'ly do', ...patch })

describe('validateSuspend', () => {
  it('7 ngày, 30 ngày và vĩnh viễn (days = null)', () => {
    expect(validateSuspend(form())).toEqual({ ok: true, spec: { days: 7, reason: 'ly do' } })
    expect(validateSuspend(form({ duration: '30' }))).toEqual({ ok: true, spec: { days: 30, reason: 'ly do' } })
    expect(validateSuspend(form({ duration: 'permanent' }))).toEqual({ ok: true, spec: { days: null, reason: 'ly do' } })
  })

  it('"Số ngày khác" phải là số nguyên ≥ 1', () => {
    expect(validateSuspend(form({ duration: 'custom', customDays: ' 12 ' }))).toEqual({ ok: true, spec: { days: 12, reason: 'ly do' } })
    for (const customDays of ['', '0', '-3', '1.5', '2e3', 'abc', '99999999999999999999']) {
      expect(validateSuspend(form({ duration: 'custom', customDays }))).toEqual({ ok: false, errors: { days: 'invalid' } })
    }
  })

  it('số ngày tự nhập bị bỏ qua khi chọn thời hạn khác', () => {
    expect(validateSuspend(form({ duration: '30', customDays: 'abc' })).ok).toBe(true)
  })

  it('lý do bắt buộc sau khi trim và tối đa 255 ký tự', () => {
    expect(validateSuspend(form({ reason: '   ' }))).toEqual({ ok: false, errors: { reason: 'required' } })
    expect(validateSuspend(form({ reason: 'a'.repeat(SUSPEND_REASON_MAX) })).ok).toBe(true)
    expect(validateSuspend(form({ reason: 'a'.repeat(SUSPEND_REASON_MAX + 1) }))).toEqual({ ok: false, errors: { reason: 'tooLong' } })
    expect(validateSuspend(form({ reason: `  ${'a'.repeat(SUSPEND_REASON_MAX)}  ` })).ok).toBe(true)
  })

  it('báo đủ cả hai lỗi cùng lúc', () => {
    expect(validateSuspend(form({ duration: 'custom', customDays: '0', reason: '' }))).toEqual({ ok: false, errors: { reason: 'required', days: 'invalid' } })
  })
})
