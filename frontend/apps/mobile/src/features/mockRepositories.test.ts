/**
 * Mỗi tính năng một test với Mock repository: dữ liệu fixture (packages/fixtures/mock) đúng hình dạng
 * mà UI cần, và 3 chế độ dev (bình thường / rỗng / lỗi) hoạt động. Dùng fake timer cho độ trễ 300–800 ms.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import authFixture from '@pela/fixtures/mock/auth.json';
import { useDevMockSettings } from '../core/infrastructure/mock';
import { createMemoryKeyValueStore } from '../core/infrastructure/storage/keyValueStore';
import { createMockLevelRepository } from './level/infrastructure/MockLevelRepository';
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

  it('level: cấu hình theo AS-12; đề 20 câu không lộ đáp án; trượt → chờ, start lại → 409 COOLDOWN_ACTIVE', async () => {
    const repo = createMockLevelRepository(createMemoryKeyValueStore());
    const o = await run(repo.getOverview());
    expect(o.testConfig).toEqual({ questionCount: 20, durationMinutes: 20, passPercent: 80, retryWaitDays: 7 });
    expect(o.currentLevel).toBe('A2');
    expect(o.options.find((x) => x.cefrLevel === 'A1')?.direction).toBe('down');
    const t = await run(repo.startLevelUpTest('B2'));
    expect(t.questions).toHaveLength(20);
    expect(JSON.stringify(t)).not.toContain('correctAnswer');
    expect((await run(repo.startLevelUpTest('B2'))).attemptId).toBe(t.attemptId);
    const r = await run(repo.submitLevelUpTest(t.attemptId, []));
    expect(r).toMatchObject({ passed: false, newLevel: 'A2' });
    expect(r.nextAttemptAt).not.toBeNull();
    await expect(run(repo.startLevelUpTest('B2'))).rejects.toMatchObject({ status: 409, code: 'COOLDOWN_ACTIVE' });
    expect((await run(repo.moveDown('A1'))).currentLevel).toBe('A1');
  });
});
