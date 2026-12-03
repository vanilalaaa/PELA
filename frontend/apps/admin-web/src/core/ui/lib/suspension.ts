/** Lý do đình chỉ tối đa 255 ký tự (UC-16, ADMIN-FLOW-5; khớp `users.suspend_reason varchar(255)`). */
export const SUSPEND_REASON_MAX = 255

export type SuspendDuration = '7' | '30' | 'custom' | 'permanent'

/** Giá trị form Đình chỉ: `customDays` là chuỗi người nhập, chỉ dùng khi `duration = 'custom'`. */
export interface SuspendForm {
  duration: SuspendDuration
  customDays: string
  reason: string
}

/** Kết quả gửi lên: `days = null` là vĩnh viễn (B.9). `reason` đã trim. */
export interface SuspendSpec {
  days: number | null
  reason: string
}

export interface SuspendErrors {
  reason?: 'required' | 'tooLong'
  days?: 'invalid'
}

/** Kiểm form Đình chỉ: lý do bắt buộc (sau khi trim) và ≤ 255 ký tự; "Số ngày khác" là số nguyên ≥ 1. */
export function validateSuspend(form: SuspendForm): { ok: true; spec: SuspendSpec } | { ok: false; errors: SuspendErrors } {
  const errors: SuspendErrors = {}
  const reason = form.reason.trim()
  if (reason === '') errors.reason = 'required'
  else if (reason.length > SUSPEND_REASON_MAX) errors.reason = 'tooLong'

  let days: number | null = null
  if (form.duration === '7') days = 7
  else if (form.duration === '30') days = 30
  else if (form.duration === 'custom') {
    const raw = form.customDays.trim()
    const n = /^\d+$/.test(raw) ? Number(raw) : NaN
    if (Number.isSafeInteger(n) && n >= 1) days = n
    else errors.days = 'invalid'
  }
  if (errors.reason || errors.days) return { ok: false, errors }
  return { ok: true, spec: { days, reason } }
}
