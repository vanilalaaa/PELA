import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../http/ApiRequestError';
import { call, createApiClient, unwrap } from '../http/createApiClient';
import { createMemoryTokenStore } from '../http/tokenStore';
import { createMemoryKeyValueStore } from '../storage/keyValueStore';
import { EMPTY_SCENARIO, FAKE_FAULTS, createFakeServer, fail, noContent, reply, type FakeRoute, type FakeServer } from './index';

const ME = '00000000-0000-4000-8000-000000000001';

/** Server giả có login/refresh tối thiểu và vài route để thử phần lõi. */
function setup(options: Parameters<typeof createFakeServer>[0] = {}) {
  const server = createFakeServer(options);
  server.on('POST /auth/login', () => reply(200, server.sessions.issue(ME)), { public: true });
  server.on('POST /auth/refresh', (req) => {
    const tokens = server.sessions.rotate((req.body as { refreshToken: string }).refreshToken);
    return tokens ? reply(200, tokens) : fail(401, 'INVALID_REFRESH_TOKEN');
  }, { public: true });
  server.on('GET /profile/me', (req) => reply(200, { userId: req.userId, who: 'me' }));
  server.on('GET /profile/{userId}', (req) => reply(200, { userId: req.params.userId, who: 'other' }));
  server.on('POST /reports', (req) =>
    server.idempotent(req, { id: (req.body as { reportId: string }).reportId, conflictCode: 'REPORT_ID_CONFLICT' }, () => {
      const count = server.slice('reports', () => ({ n: 0 }));
      count.get().n += 1;
      return reply(200, { reportId: (req.body as { reportId: string }).reportId, n: count.get().n });
    }),
  );
  const tokenStore = createMemoryTokenStore();
  const onSessionExpired = vi.fn();
  const api = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired, fetchFn: server.fetch });
  return { server, api, tokenStore, onSessionExpired };
}

async function login(server: FakeServer, tokenStore: ReturnType<typeof createMemoryTokenStore>) {
  const tokens = server.sessions.issue(ME);
  await tokenStore.set(tokens);
  return tokens;
}

describe('fake server', () => {
  it('chỉ nhận route có trong hợp đồng (typecheck)', () => {
    const server = createFakeServer();
    // @ts-expect-error đường dẫn không có trong openapi lẫn PendingPaths
    const unknownPath: FakeRoute = 'GET /not/in/contract';
    // @ts-expect-error method không có cho đường dẫn này
    const wrongMethod: FakeRoute = 'DELETE /auth/login';
    expect([unknownPath, wrongMethod]).toHaveLength(2);
    expect(() => server.on('GET /me', () => noContent())).not.toThrow();
    expect(() => server.on('GET /me', () => noContent())).toThrow(/twice/);
  });

  it('gắn người gọi theo Bearer; thiếu token → 401 INVALID_TOKEN', async () => {
    const { server, api, tokenStore } = setup();
    const anonymous = await api.client.GET('/profile/me');
    expect(anonymous.response.status).toBe(401);
    await login(server, tokenStore);
    const res = await api.client.GET('/profile/me');
    expect(res.data).toMatchObject({ userId: ME, who: 'me' });
  });

  it('đường dẫn tĩnh thắng đường dẫn có tham số; tham số được giải mã', async () => {
    const { server, api, tokenStore } = setup();
    await login(server, tokenStore);
    expect((await api.client.GET('/profile/me')).data).toMatchObject({ who: 'me' });
    const other = await api.client.GET('/profile/{userId}', { params: { path: { userId: 'abc-1' } } });
    expect(other.data).toMatchObject({ who: 'other', userId: 'abc-1' });
  });

  it('route chưa đăng ký → 404 NOT_FOUND', async () => {
    const { server, api, tokenStore } = setup();
    await login(server, tokenStore);
    const res = await api.client.GET('/friends');
    expect(res.response.status).toBe(404);
    expect(res.error).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('access token hết hạn → middleware refresh một lần rồi gửi lại', async () => {
    const { server, api, tokenStore, onSessionExpired } = setup();
    const first = await login(server, tokenStore);
    server.sessions.expireAccessTokens();
    const res = await api.client.GET('/profile/me');
    expect(res.data).toMatchObject({ userId: ME });
    const rotated = await tokenStore.get();
    expect(rotated?.refreshToken).not.toBe(first.refreshToken);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('refresh token bị thu hồi → báo hết phiên', async () => {
    const { server, api, tokenStore, onSessionExpired } = setup();
    await login(server, tokenStore);
    server.sessions.revokeUser(ME);
    const res = await api.client.GET('/profile/me');
    expect(res.response.status).toBe(401);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('tiêm lỗi theo route và số lượt; 429 có Retry-After', async () => {
    const { server, api, tokenStore } = setup();
    await login(server, tokenStore);
    server.inject({ ...FAKE_FAULTS.rateLimited, route: 'GET /profile/me', times: 1 });
    const error = await call(async () => unwrap(await api.client.GET('/profile/me'))).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status: 429, code: 'TOO_MANY_REQUESTS', retryAfterSec: 30 });
    expect((await api.client.GET('/profile/me')).response.status).toBe(200);
  });

  it.each([
    ['suspended', 403, 'ACCOUNT_SUSPENDED'],
    ['conflict', 409, 'CONFLICT'],
    ['validation', 422, 'VALIDATION_FAILED'],
    ['serverError', 500, 'INTERNAL_ERROR'],
  ] as const)('lỗi mẫu %s → %i %s, gỡ được', async (name, status, code) => {
    const { server, api, tokenStore } = setup();
    await login(server, tokenStore);
    const remove = server.inject(FAKE_FAULTS[name]);
    const res = await api.client.GET('/profile/me');
    expect(res.response.status).toBe(status);
    expect(res.error).toMatchObject({ error: { code } });
    remove();
    expect((await api.client.GET('/profile/me')).response.status).toBe(200);
  });

  it('lỗi 401 tiêm một lượt: middleware refresh rồi gửi lại thành công', async () => {
    const { server, api, tokenStore } = setup();
    await login(server, tokenStore);
    server.inject({ ...FAKE_FAULTS.unauthorized, route: 'GET /profile/me', times: 1 });
    expect((await api.client.GET('/profile/me')).response.status).toBe(200);
  });

  it('idempotent theo id client: cùng body → phát lại, body khác → 409', async () => {
    const { server, api, tokenStore } = setup();
    await login(server, tokenStore);
    const body = { reportId: 'r-1', userId: 'u-2', reason: 'spam' as const };
    const a = await api.client.POST('/reports', { body });
    const b = await api.client.POST('/reports', { body: { reason: 'spam', userId: 'u-2', reportId: 'r-1' } });
    expect(a.data).toEqual(b.data);
    expect(a.data).toMatchObject({ n: 1 });
    const c = await api.client.POST('/reports', { body: { ...body, reason: 'other', note: 'x' } });
    expect(c.response.status).toBe(409);
    expect(c.error).toMatchObject({ error: { code: 'REPORT_ID_CONFLICT' } });
  });

  it('trạng thái lưu qua KeyValueStore và giữ sau khi tạo lại server; reset xóa hết', async () => {
    const store = createMemoryKeyValueStore();
    const first = setup({ store });
    await login(first.server, first.tokenStore);
    await first.api.client.POST('/reports', { body: { reportId: 'r-1', userId: 'u-2', reason: 'spam' } });

    const second = setup({ store });
    await second.tokenStore.set((await first.tokenStore.get())!);
    const again = await second.api.client.POST('/reports', { body: { reportId: 'r-2', userId: 'u-2', reason: 'spam' } });
    expect(again.data).toMatchObject({ n: 2 });

    await second.server.reset();
    expect(await store.get('mock.fakeServer.v1')).toBeNull();
    expect((await second.api.client.GET('/profile/me')).response.status).toBe(401);
  });

  it('reset tắt mọi kịch bản dev, giữ "empty" vì đi theo chế độ Rỗng', async () => {
    const server = createFakeServer();
    server.defineScenario({ id: 'writing.quota', description: 'Hết lượt chấm' });
    server.defineScenario({ id: 'writing.ai', description: 'AI lỗi' });
    server.setScenario('writing.quota', true);
    server.setScenario('writing.ai', true);
    server.setScenario(EMPTY_SCENARIO, true);
    await server.reset();
    expect(server.scenarios().filter((s) => s.active).map((s) => s.id)).toEqual([EMPTY_SCENARIO]);
  });

  it('kịch bản dev: có sẵn "empty", kịch bản lạ báo lỗi', () => {
    const server = createFakeServer();
    server.defineScenario({ id: 'writing.quota', description: 'Hết lượt chấm' });
    server.setScenario(EMPTY_SCENARIO, true);
    expect(server.isScenario(EMPTY_SCENARIO)).toBe(true);
    expect(server.scenarios().map((s) => [s.id, s.active])).toEqual([
      [EMPTY_SCENARIO, true],
      ['writing.quota', false],
    ]);
    expect(() => server.setScenario('nope', true)).toThrow();
  });

  it('nextId cấp UUID tăng dần theo prefix; prefix sai báo lỗi', () => {
    const server = createFakeServer();
    expect(server.nextId('8d000000')).toBe('8d000000-0000-4000-8000-000000000001');
    expect(server.nextId('8d000000')).toBe('8d000000-0000-4000-8000-000000000002');
    expect(server.nextId('a1000000')).toBe('a1000000-0000-4000-8000-000000000001');
    expect(() => server.nextId('xyz')).toThrow();
  });

  it('độ trễ lấy từ latencyMs cho mỗi yêu cầu', async () => {
    const latencyMs = vi.fn(() => 0);
    const { api } = setup({ latencyMs });
    await api.client.POST('/auth/login', { body: { email: 'a@b.c', password: 'x' } });
    expect(latencyMs).toHaveBeenCalledTimes(1);
  });

  it('handler ném lỗi → 500 INTERNAL_ERROR', async () => {
    const server = createFakeServer();
    server.on('GET /health', () => {
      throw new Error('boom');
    }, { public: true });
    const res = await server.fetch(`${server.baseUrl}/health`);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: { code: 'INTERNAL_ERROR' } });
  });

  it('đọc query string', async () => {
    const server = createFakeServer();
    server.on('GET /settings/help', (req) => reply(200, { lang: req.query.get('lang'), q: req.query.get('missing') }), { public: true });
    const res = await server.fetch(`${server.baseUrl}/settings/help?lang=vi&x=a%3Db`);
    expect(await res.json()).toEqual({ lang: 'vi', q: null });
  });
});
