import { toApiRequestError, toNetworkError } from '@pela/api-contract'

/**
 * Chạy lời gọi openapi-fetch: lỗi mạng (fetch reject) thành ApiRequestError status 0; HTTP lỗi thành ApiRequestError theo
 * khuôn chung `{"error":{code,message,details}}`. Dùng trong mọi `Api*Repository`.
 */
export async function send<T>(run: () => Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T | undefined> {
  let result: { data?: T; error?: unknown; response: Response }
  try {
    result = await run()
  } catch (cause) {
    throw toNetworkError(cause)
  }
  if (!result.response.ok) throw toApiRequestError(result.response.status, result.error, result.response.headers)
  return result.data
}

/** Như `send` nhưng thiếu body thì coi là lỗi máy chủ (502). */
export async function sendRequired<T>(run: () => Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const data = await send(run)
  if (data === undefined) throw toApiRequestError(502, null)
  return data
}
