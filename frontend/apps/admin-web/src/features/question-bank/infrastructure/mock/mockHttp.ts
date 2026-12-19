/** Trợ giúp HTTP chung cho các server giả (Listening, Writing): trả JSON/CSV, lỗi theo khuôn `{"error":{code,message,details}}`. */

export const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { ...(typeof body === 'string' ? { 'Content-Type': 'text/csv; charset=utf-8' } : { 'Content-Type': 'application/json' }), ...headers },
  })

export const fail = (status: number, code: string, message: string, details: unknown = {}, headers: Record<string, string> = {}) =>
  reply(status, { error: { code, message, details } }, headers)

export const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve())
