/** Lỗi gọi API theo khuôn {"error":{"code","message","details"}}; status 0 = mất mạng hoặc không tới được server. */
export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
    this.details = details
  }
}
