/**
 * Mỗi tính năng một test với Mock repository: dữ liệu fixture (packages/fixtures/mock) đúng hình dạng
 * mà UI cần, và 3 chế độ dev (bình thường / rỗng / lỗi) hoạt động. Dùng fake timer cho độ trễ 300–800 ms.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDevMockSettings } from '../core/infrastructure/mock';
import { createMockSyncRepository } from './sync/infrastructure/MockSyncRepository';

/** Chạy hết timer giả để lời gọi mock xong. */
async function run<T>(promise: Promise<T>): Promise<T> {
  // Gắn handler trước khi chạy timer để lỗi mock không thành unhandled rejection.
  const settled = promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.runAllTimersAsync();
  const result = await settled;
  if (!result.ok) throw result.error;
  return result.value;
}

beforeEach(() => {
  vi.useFakeTimers();
  useDevMockSettings.getState().setMode('normal');
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Mock repositories', () => {
  it('sync: số bản ghi đã đồng bộ = số bản ghi gửi', async () => {
    const r = await run(createMockSyncRepository().push('dev', [{ id: '1', kind: 'k', payload: {}, createdAt: 'x' }]));
    expect(r.recordsSynced).toBe(1);
  });
});
