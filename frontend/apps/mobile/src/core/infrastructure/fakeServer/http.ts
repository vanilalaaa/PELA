/** Trợ giúp HTTP cho handler của server giả: JSON và lỗi theo khuôn `{"error":{code,message,details}}` (Bảng 6.1). */

export const reply = <T>(status: number, body: T, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export const noContent = (status: 202 | 204 = 204): Response => new Response(null, { status });

export const fail = (
  status: number,
  code: string,
  options: { message?: string; details?: unknown; retryAfterSec?: number } = {},
): Response =>
  reply(
    status,
    { error: { code, message: options.message ?? code, details: options.details ?? null } },
    options.retryAfterSec === undefined ? {} : { 'Retry-After': String(options.retryAfterSec) },
  );

/**
 * Lỗi tham số query như backend Spring (`GlobalExceptionHandler`): thiếu `@RequestParam` bắt buộc → 400 `BAD_REQUEST`
 * không có details; giá trị không đổi được sang kiểu của tham số (số, enum Java) → 400 `BAD_REQUEST` kèm `{field}`.
 * Giá trị đúng kiểu nhưng sai luật (khoảng, enum dạng chuỗi, mẫu) do service kiểm và trả 422 `VALIDATION_FAILED`.
 * Tên tham số lạ bị bỏ qua như Spring.
 */
export const missingParam = (): Response => fail(400, 'BAD_REQUEST', { message: 'Bad Request' });
export const typeMismatch = (field: string): Response => fail(400, 'BAD_REQUEST', { message: 'Invalid value for parameter', details: { field } });

/** Tham số `int` của Spring: vắng thì `fallback`; không phải số nguyên thì 400 (`typeMismatch`). */
export function intParam(query: { get(name: string): string | null }, name: string, fallback: number): number | Response {
  const raw = query.get(name);
  if (raw === null) return fallback;
  return /^[+-]?\d+$/.test(raw.trim()) ? Number(raw.trim()) : typeMismatch(name);
}

/** JSON có khoá sắp xếp, để so hai body bất kể thứ tự khoá (idempotent theo id client). */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/** Đọc query string (không dựa vào `URL`/`URLSearchParams` vì bản của React Native thiếu nhiều hàm). */
export interface FakeQuery {
  get(name: string): string | null;
  getAll(name: string): string[];
}

export function parseQuery(search: string): FakeQuery {
  const values = new Map<string, string[]>();
  for (const part of search.replace(/^\?/, '').split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const rawKey = eq < 0 ? part : part.slice(0, eq);
    const rawValue = eq < 0 ? '' : part.slice(eq + 1);
    const key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
    const value = decodeURIComponent(rawValue.replace(/\+/g, ' '));
    values.set(key, [...(values.get(key) ?? []), value]);
  }
  return { get: (name) => values.get(name)?.[0] ?? null, getAll: (name) => values.get(name) ?? [] };
}
