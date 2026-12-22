import type { Schemas } from '@pela/api-contract';
import { createMemoryKeyValueStore, type KeyValueStore } from '../storage/keyValueStore';
import { fail, parseQuery, stableStringify, type FakeQuery } from './http';
import { compileRoute, matchRoute, type CompiledRoute, type FakeRoute } from './routes';

/**
 * SERVER GIẢ dùng chung cho mọi feature ở chế độ mock: một `fetch` mô phỏng `/v1` để `Api<Feature>Repository` thật
 * chạy nguyên vẹn (client openapi-fetch, middleware Bearer + refresh, bộ chuyển DTO → domain). Handler của từng feature
 * đăng ký route bằng `on()`; route chỉ nhận đường dẫn có trong hợp đồng (`FakeRoute`).
 * Chỉ dùng trong bản dev và test: chỉ `app/mockWiring` và file test được import (luật dependency-cruiser).
 */

export const FAKE_BASE_URL = 'http://fake.pela.local/v1';
const DEFAULT_STORAGE_KEY = 'mock.fakeServer.v1';
/** Thời hạn access token giả (giây), như `expiresIn` của Supabase. */
export const FAKE_ACCESS_TTL_SEC = 3600;

export interface FakeRequest {
  route: FakeRoute;
  params: Record<string, string>;
  query: FakeQuery;
  /** Body JSON đã parse; undefined nếu không có hoặc không phải JSON. */
  body: unknown;
  headers: Headers;
  /** Người gọi theo access token; null ở route công khai không gửi token. */
  userId: string | null;
}

export type FakeHandler = (req: FakeRequest) => Response | Promise<Response>;

export interface FakeSlice<T> {
  get(): T;
  set(value: T): void;
}

export interface FakeSessions {
  issue(userId: string): Schemas['TokenResponse'];
  /** Đổi refresh token lấy cặp mới (refresh token cũ hết hiệu lực); null nếu không hợp lệ. */
  rotate(refreshToken: string): Schemas['TokenResponse'] | null;
  userOf(accessToken: string): string | null;
  revokeAccess(accessToken: string): void;
  revokeUser(userId: string): void;
  /** Cho mọi access token hết hạn ngay (dev/test luồng 401 → refresh). */
  expireAccessTokens(): void;
}

/** Lỗi tiêm vào route (hoặc mọi route nếu bỏ `route`) cho `times` lượt kế tiếp (mặc định: tới khi gỡ). */
export interface FakeFault {
  status: number;
  code: string;
  message?: string;
  details?: unknown;
  retryAfterSec?: number;
  route?: FakeRoute;
  times?: number;
}

/** Lỗi mẫu theo mã mặc định của openapi (`components.responses`). */
export const FAKE_FAULTS = {
  unauthorized: { status: 401, code: 'INVALID_TOKEN' },
  suspended: { status: 403, code: 'ACCOUNT_SUSPENDED', details: { reason: null, suspendedUntil: null } },
  conflict: { status: 409, code: 'CONFLICT' },
  validation: { status: 422, code: 'VALIDATION_FAILED', details: [] },
  rateLimited: { status: 429, code: 'TOO_MANY_REQUESTS', retryAfterSec: 30 },
  serverError: { status: 500, code: 'INTERNAL_ERROR' },
} as const satisfies Record<string, FakeFault>;

/** Kịch bản dev bật/tắt được từ DevUiKit; handler đọc bằng `isScenario`. */
export interface FakeScenario {
  id: string;
  description: string;
}

/** Kịch bản có sẵn: danh sách trả rỗng (thay chế độ `empty` của mock cũ). */
export const EMPTY_SCENARIO = 'empty';

export interface FakeServerOptions {
  /** Nơi lưu trạng thái giữa các lần mở app; mặc định bộ nhớ (test). */
  store?: KeyValueStore;
  storageKey?: string;
  /** Độ trễ mỗi yêu cầu (ms); test để 0, dev 300–800. */
  latencyMs?: () => number;
  now?: () => number;
}

export interface FakeServer {
  readonly baseUrl: string;
  readonly fetch: typeof fetch;
  on(route: FakeRoute, handler: FakeHandler, options?: { public?: boolean }): void;
  routes(): FakeRoute[];
  slice<T>(name: string, init: () => T): FakeSlice<T>;
  readonly sessions: FakeSessions;
  now(): number;
  /** UUID xác định do "server" cấp: `{prefix}-0000-4000-8000-{số thứ tự 12 chữ số}`; `prefix` là 8 ký tự hex. */
  nextId(prefix: string): string;
  inject(fault: FakeFault): () => void;
  clearFaults(): void;
  defineScenario(scenario: FakeScenario): void;
  scenarios(): (FakeScenario & { active: boolean })[];
  setScenario(id: string, active: boolean): void;
  isScenario(id: string): boolean;
  /**
   * Ghi theo id do client sinh (BR-23): cùng id + cùng body → trả lại đúng phản hồi lần trước; cùng id + body khác
   * → 409 `conflictCode`. Chỉ ghi nhớ phản hồi thành công.
   */
  idempotent(req: FakeRequest, options: { id: string; conflictCode: string }, produce: () => Response | Promise<Response>): Promise<Response>;
  /** Lưu trạng thái ngay (sau khi sửa slice ngoài một request). */
  flush(): Promise<void>;
  /** Nạp trạng thái đã lưu; gọi trước khi đọc slice ngoài một request (đọc trước khi nạp sẽ đè dữ liệu đã lưu). */
  load(): Promise<void>;
  /**
   * Xóa mọi trạng thái (cả phiên đăng nhập) về dữ liệu mẫu và tắt mọi kịch bản dev, trừ `empty` (đi theo chế độ "Rỗng"
   * của DevUiKit, xem devMode.ts).
   */
  reset(): Promise<void>;
}

interface Registered extends CompiledRoute {
  handler: FakeHandler;
  isPublic: boolean;
}

interface SessionData {
  seq: number;
  access: Record<string, { userId: string; expiresAt: number }>;
  refresh: Record<string, string>;
}

interface IdempotencyEntry {
  hash: string;
  status: number;
  body: string | null;
}

const sleep = (ms: number) => (ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve());

/** `http://host/v1/a/b?x=1` → `{ path: '/a/b', search: '?x=1' }` (không dùng `URL` của React Native). */
function splitUrl(url: string, basePath: string): { path: string; search: string } {
  const m = /^[a-z]+:\/\/[^/]+([^?#]*)(\?[^#]*)?/i.exec(url);
  const full = m?.[1] ?? url;
  const path = full.startsWith(basePath) ? full.slice(basePath.length) || '/' : full;
  return { path, search: m?.[2] ?? '' };
}

export function createFakeServer(options: FakeServerOptions = {}): FakeServer {
  const store = options.store ?? createMemoryKeyValueStore();
  const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const latency = options.latencyMs ?? (() => 0);
  const now = options.now ?? Date.now;
  const basePath = '/v1';

  const registered: Registered[] = [];
  const faults: FakeFault[] = [];
  const scenarioDefs = new Map<string, FakeScenario>([[EMPTY_SCENARIO, { id: EMPTY_SCENARIO, description: 'Danh sách trả rỗng' }]]);
  const activeScenarios = new Set<string>();

  let data: Record<string, unknown> = {};
  let loading: Promise<void> | null = null;
  let dirty = false;

  const ensureLoaded = () =>
    (loading ??= store.get(storageKey).then((raw) => {
      if (!raw) return;
      try {
        data = { ...JSON.parse(raw), ...data };
      } catch {
        // Trạng thái hỏng: bắt đầu lại từ dữ liệu mẫu.
      }
    }));

  const flush = async () => {
    dirty = false;
    await store.set(storageKey, JSON.stringify(data));
  };

  function slice<T>(name: string, init: () => T): FakeSlice<T> {
    return {
      get: () => {
        if (!(name in data)) data[name] = init();
        return data[name] as T;
      },
      set: (value) => {
        data[name] = value;
        dirty = true;
      },
    };
  }

  const sessionSlice = slice<SessionData>('__sessions', () => ({ seq: 0, access: {}, refresh: {} }));
  const idempotencySlice = slice<Record<string, IdempotencyEntry>>('__idempotency', () => ({}));
  const idSlice = slice<Record<string, number>>('__ids', () => ({}));

  const sessions: FakeSessions = {
    issue(userId) {
      const s = sessionSlice.get();
      s.seq += 1;
      const accessToken = `fake-access.${s.seq}`;
      const refreshToken = `fake-refresh.${s.seq}`;
      s.access[accessToken] = { userId, expiresAt: now() + FAKE_ACCESS_TTL_SEC * 1000 };
      s.refresh[refreshToken] = userId;
      dirty = true;
      return { accessToken, refreshToken, expiresIn: FAKE_ACCESS_TTL_SEC, tokenType: 'bearer' };
    },
    rotate(refreshToken) {
      const s = sessionSlice.get();
      const userId = s.refresh[refreshToken];
      if (!userId) return null;
      delete s.refresh[refreshToken];
      return sessions.issue(userId);
    },
    userOf(accessToken) {
      const entry = sessionSlice.get().access[accessToken];
      return entry && entry.expiresAt > now() ? entry.userId : null;
    },
    revokeAccess(accessToken) {
      delete sessionSlice.get().access[accessToken];
      dirty = true;
    },
    revokeUser(userId) {
      const s = sessionSlice.get();
      for (const [token, entry] of Object.entries(s.access)) if (entry.userId === userId) delete s.access[token];
      for (const [token, owner] of Object.entries(s.refresh)) if (owner === userId) delete s.refresh[token];
      dirty = true;
    },
    expireAccessTokens() {
      for (const entry of Object.values(sessionSlice.get().access)) entry.expiresAt = 0;
      dirty = true;
    },
  };

  function takeFault(route: FakeRoute): FakeFault | null {
    const index = faults.findIndex((f) => f.route === undefined || f.route === route);
    if (index < 0) return null;
    const fault = faults[index]!;
    if (fault.times !== undefined) {
      if (fault.times <= 1) faults.splice(index, 1);
      else faults[index] = { ...fault, times: fault.times - 1 };
    }
    return fault;
  }

  async function handle(request: Request): Promise<Response> {
    await ensureLoaded();
    await sleep(latency());
    const { path, search } = splitUrl(request.url, basePath);
    const found = matchRoute(registered, request.method.toUpperCase(), path);
    if (!found) return fail(404, 'NOT_FOUND', { message: `No fake handler for ${request.method} ${path}` });
    const entry = found.compiled as Registered;

    const fault = takeFault(entry.route);
    if (fault) return fail(fault.status, fault.code, { message: fault.message, details: fault.details, retryAfterSec: fault.retryAfterSec });

    const bearer = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? null;
    const userId = bearer ? sessions.userOf(bearer) : null;
    if (!entry.isPublic && !userId) return fail(401, 'INVALID_TOKEN', { message: 'Missing or expired access token' });

    // Tải file (multipart) không phải JSON: handler chỉ cần biết có file, nội dung không đọc được ở fetch giả.
    const multipart = (request.headers.get('Content-Type') ?? '').startsWith('multipart/form-data');
    const text = request.method === 'GET' || multipart ? '' : await request.text();
    let body: unknown;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        return fail(400, 'MALFORMED_REQUEST');
      }
    }

    let response: Response;
    try {
      response = await entry.handler({ route: entry.route, params: found.params, query: parseQuery(search), body, headers: request.headers, userId });
    } catch {
      response = fail(500, 'INTERNAL_ERROR');
    }
    if (dirty || request.method !== 'GET') await flush();
    return response;
  }

  const fakeFetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    handle(input instanceof Request ? input : new Request(String(input), init))) as typeof fetch;

  return {
    baseUrl: FAKE_BASE_URL,
    fetch: fakeFetch,
    on(route, handler, opts = {}) {
      if (registered.some((r) => r.route === route)) throw new Error(`Fake route registered twice: ${route}`);
      registered.push({ ...compileRoute(route), handler, isPublic: opts.public ?? false });
    },
    routes: () => registered.map((r) => r.route),
    slice,
    sessions,
    now,
    nextId(prefix) {
      if (!/^[0-9a-f]{8}$/.test(prefix)) throw new Error(`Fake id prefix must be 8 hex chars: ${prefix}`);
      const seq = idSlice.get();
      seq[prefix] = (seq[prefix] ?? 0) + 1;
      dirty = true;
      return `${prefix}-0000-4000-8000-${String(seq[prefix]).padStart(12, '0')}`;
    },
    inject(fault) {
      faults.push(fault);
      return () => {
        const index = faults.indexOf(fault);
        if (index >= 0) faults.splice(index, 1);
      };
    },
    clearFaults: () => {
      faults.length = 0;
    },
    defineScenario(scenario) {
      scenarioDefs.set(scenario.id, scenario);
    },
    scenarios: () => [...scenarioDefs.values()].map((s) => ({ ...s, active: activeScenarios.has(s.id) })),
    setScenario(id, active) {
      if (!scenarioDefs.has(id)) throw new Error(`Unknown fake scenario: ${id}`);
      if (active) activeScenarios.add(id);
      else activeScenarios.delete(id);
    },
    isScenario: (id) => activeScenarios.has(id),
    async idempotent(req, { id, conflictCode }, produce) {
      const key = `${req.route} ${req.userId ?? '-'} ${id}`;
      const hash = stableStringify(req.body);
      const seen = idempotencySlice.get()[key];
      if (seen) {
        if (seen.hash !== hash) return fail(409, conflictCode, { details: { id } });
        return new Response(seen.body, { status: seen.status, headers: seen.body === null ? {} : { 'Content-Type': 'application/json' } });
      }
      const response = await produce();
      if (response.ok) {
        const bodyText = response.status === 204 ? null : await response.clone().text();
        idempotencySlice.get()[key] = { hash, status: response.status, body: bodyText || null };
        dirty = true;
      }
      return response;
    },
    load: ensureLoaded,
    async flush() {
      await ensureLoaded();
      await flush();
    },
    async reset() {
      await ensureLoaded();
      data = {};
      dirty = false;
      for (const id of [...activeScenarios]) if (id !== EMPTY_SCENARIO) activeScenarios.delete(id);
      await store.remove(storageKey);
    },
  };
}
