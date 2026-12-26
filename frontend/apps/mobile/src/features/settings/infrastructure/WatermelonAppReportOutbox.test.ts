import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Outbox } from '../../../core/infrastructure/database/models';
import { createTestDatabase } from '../../../test/createTestDatabase';
import type { AppReportInput } from '../application/types';
import { learnerOutboxes } from '../../profile/application/logoutFlow';
import { createSettingsUseCases } from '../application/settingsUseCases';
import { createWatermelonAppReportOutbox } from './WatermelonAppReportOutbox';

const report = (id: string): AppReportInput => ({ reportId: id, category: 'bug', message: 'x', source: 'settings', context: {}, questionId: null, clipId: null });
const LEGACY = (u: string) => `appReport.outbox.${u}`;
const ids = (items: AppReportInput[]) => items.map((r) => r.reportId);

describe('WatermelonAppReportOutbox', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mỗi báo cáo một dòng entity_table app_report; cùng reportId không nhân đôi; lọc theo user, giữ thứ tự', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonAppReportOutbox(async () => db);
    await outbox.enqueue('u1', report('r1'));
    await outbox.enqueue('u1', report('r2'));
    await outbox.enqueue('u1', report('r1'));
    await outbox.enqueue('u2', report('r3'));
    expect(ids(await outbox.pending('u1'))).toEqual(['r1', 'r2']);
    const rows = await db.get('outbox').query().fetch();
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => (r as unknown as { entityTable: string }).entityTable === 'app_report')).toBe(true);
  });

  it('nhiều báo cáo ghi trong cùng một mili giây vẫn giữ thứ tự: created_at tăng ngặt', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const db = createTestDatabase();
    await db.localStorage.set(LEGACY('u1'), [report('r1'), report('r2')]); // chuyển trong một batch
    const outbox = createWatermelonAppReportOutbox(async () => db);
    await outbox.enqueue('u1', report('r3'));
    expect(ids(await outbox.pending('u1'))).toEqual(['r1', 'r2', 'r3']);
    const rows = await db.get<Outbox>('outbox').query().fetch();
    expect(rows.map((r) => r.createdAt.getTime()).sort((a, b) => a - b)).toEqual([1000, 1001, 1002]);
  });

  it('remove chỉ xoá đúng một báo cáo của đúng người dùng', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonAppReportOutbox(async () => db);
    await outbox.enqueue('u1', report('r1'));
    await outbox.enqueue('u1', report('r2'));
    await outbox.enqueue('u2', report('r1'));
    await outbox.remove('u1', 'r1');
    await outbox.remove('u1', 'khong-co'); // không có thì thôi
    expect(ids(await outbox.pending('u1'))).toEqual(['r2']);
    expect(ids(await outbox.pending('u2'))).toEqual(['r1']);
  });

  it('xếp hàng và xoá chạy cùng lúc không làm mất báo cáo của nhau', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonAppReportOutbox(async () => db);
    await outbox.enqueue('u1', report('old'));
    await Promise.all([outbox.enqueue('u1', report('a')), outbox.remove('u1', 'old'), outbox.enqueue('u1', report('b')), outbox.enqueue('u1', report('a'))]);
    expect(ids(await outbox.pending('u1')).sort()).toEqual(['a', 'b']);
  });

  it('chuyển hàng chờ ở localStorage sang bảng outbox một lần rồi xoá khoá cũ', async () => {
    const db = createTestDatabase();
    await db.localStorage.set(LEGACY('u1'), [report('r1'), report('r2')]);
    await db.localStorage.set(LEGACY('u2'), [report('r9')]);
    const outbox = createWatermelonAppReportOutbox(async () => db);
    // Hai lời gọi đầu chạy song song: vẫn chỉ chuyển một lần.
    const [a, b] = await Promise.all([outbox.pending('u1'), outbox.pending('u1')]);
    expect(ids(a)).toEqual(['r1', 'r2']);
    expect(ids(b)).toEqual(['r1', 'r2']);
    expect(await db.localStorage.get(LEGACY('u1'))).toBeUndefined();
    expect(await db.localStorage.get(LEGACY('u2'))).toBeDefined(); // người dùng khác chưa mở app
    expect(await db.get('outbox').query().fetchCount()).toBe(2);
    const again = createWatermelonAppReportOutbox(async () => db);
    expect(await again.pending('u1')).toHaveLength(2);
    expect(await db.get('outbox').query().fetchCount()).toBe(2);
  });

  it('khoá cũ hỏng thì bỏ, báo cáo đã có trong bảng không bị nhân đôi', async () => {
    const db = createTestDatabase();
    await db.localStorage.set(LEGACY('u1'), { not: 'a list' });
    await db.localStorage.set(LEGACY('u2'), [report('r1'), { junk: true }]);
    const outbox = createWatermelonAppReportOutbox(async () => db);
    expect(await outbox.pending('u1')).toEqual([]);
    expect(await db.localStorage.get(LEGACY('u1'))).toBeUndefined();
    await outbox.enqueue('u2', report('r1'));
    expect(ids(await outbox.pending('u2'))).toEqual(['r1']);
  });

  it('learnerOutboxes đếm đúng báo cáo chờ; sync push xong thì về 0 (chặn đăng xuất, BR-13)', async () => {
    const db = createTestDatabase();
    const outbox = createWatermelonAppReportOutbox(async () => db);
    const settings = createSettingsUseCases({} as never, outbox, { newId: () => 'id' });
    const zero = { pendingCount: async () => 0 };
    const syncNow = async () => {
      for (const r of await outbox.pending('u1')) await settings.applyReportFate('u1', r, { kind: 'done', status: 'accepted', outcome: null });
    };
    const deps = learnerOutboxes('u1', { lesson: zero, listening: zero, challenge: zero, settings }, syncNow);
    await outbox.enqueue('u1', report('r1'));
    await outbox.enqueue('u1', report('r2'));
    expect(await deps.pendingCount()).toBe(2);
    expect((await deps.pendingKinds?.())?.report).toBe(2);
    await deps.syncPending();
    expect(await deps.pendingCount()).toBe(0);
  });

});
