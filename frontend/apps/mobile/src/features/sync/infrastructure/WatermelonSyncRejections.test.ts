import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { MAX_REJECTIONS, createWatermelonSyncRejections } from './WatermelonSyncRejections';

const r = (recordId: string) => ({ recordId, kind: 'lesson_answers' as const, code: 'VALIDATION_FAILED' });

describe('WatermelonSyncRejections', () => {
  it('lưu theo người học, mỗi bản ghi một lần; còn sau khi mở lại (cùng database)', async () => {
    const db = createTestDatabase();
    await createWatermelonSyncRejections(async () => db).add('u1', r('a'));
    const store = createWatermelonSyncRejections(async () => db);
    await store.add('u1', r('a'));
    await store.add('u2', r('b'));
    expect(await store.list('u1')).toEqual([r('a')]);
    expect(await store.list('u2')).toEqual([r('b')]);
  });

  it('dismiss chỉ bỏ thông báo đã hiện; thông báo đến sau vẫn còn', async () => {
    const db = createTestDatabase();
    const store = createWatermelonSyncRejections(async () => db);
    await store.add('u1', r('a'));
    await store.add('u1', r('b'));
    await store.dismiss('u1', ['a']);
    expect((await store.list('u1')).map((x) => x.recordId)).toEqual(['b']);
  });

  it(`giữ tối đa ${MAX_REJECTIONS} thông báo, bỏ cũ nhất trước; khoá hỏng thì coi là rỗng`, async () => {
    const db = createTestDatabase();
    const store = createWatermelonSyncRejections(async () => db);
    for (let i = 0; i < MAX_REJECTIONS + 2; i += 1) await store.add('u1', r(`id${i}`));
    const list = await store.list('u1');
    expect(list).toHaveLength(MAX_REJECTIONS);
    expect(list[0]!.recordId).toBe('id2');
    await db.localStorage.set('sync.rejections.u2', { junk: true });
    expect(await store.list('u2')).toEqual([]);
  });
});
