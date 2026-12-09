import { describe, expect, it } from 'vitest';
import { EMPTY_SCENARIO, createFakeServer, followDevMockMode, reply, type DevMockMode } from './index';

function setup() {
  const server = createFakeServer();
  server.on('GET /health', () => reply(200, { status: 'UP' }), { public: true });
  let mode: DevMockMode = 'normal';
  const listeners = new Set<() => void>();
  const stop = followDevMockMode(server, () => mode, (l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  });
  const setMode = (next: DevMockMode) => {
    mode = next;
    listeners.forEach((l) => l());
  };
  const health = () => server.fetch(`${server.baseUrl}/health`);
  return { server, setMode, health, stop, listeners };
}

describe('followDevMockMode', () => {
  it('"Ép lỗi" → mọi route trả 503 MOCK_FORCED_ERROR; về "Bình thường" thì gỡ', async () => {
    const { setMode, health } = setup();
    expect((await health()).status).toBe(200);
    setMode('error');
    const res = await health();
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: { code: 'MOCK_FORCED_ERROR' } });
    setMode('normal');
    expect((await health()).status).toBe(200);
  });

  it('"Rỗng" bật kịch bản danh sách rỗng, chuyển chế độ khác thì tắt', () => {
    const { server, setMode } = setup();
    setMode('empty');
    expect(server.isScenario(EMPTY_SCENARIO)).toBe(true);
    setMode('error');
    expect(server.isScenario(EMPTY_SCENARIO)).toBe(false);
  });

  it('gỡ đăng ký khi dừng', () => {
    const { stop, listeners } = setup();
    expect(listeners.size).toBe(1);
    stop();
    expect(listeners.size).toBe(0);
  });
});
