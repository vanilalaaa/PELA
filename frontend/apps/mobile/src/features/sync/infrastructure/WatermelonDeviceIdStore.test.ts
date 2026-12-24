import { describe, expect, it } from 'vitest';
import { createTestDatabase } from '../../../test/createTestDatabase';
import { DEVICE_ID_KEY, createWatermelonDeviceIdStore } from './WatermelonDeviceIdStore';

describe('WatermelonDeviceIdStore', () => {
  it('sinh một lần, các lần sau (kể cả mở lại app) trả cùng id', async () => {
    const db = createTestDatabase();
    let n = 0;
    const newId = () => `dev-${++n}`;
    const a = createWatermelonDeviceIdStore(async () => db, newId);
    const [x, y] = await Promise.all([a.get(), a.get()]);
    expect([x, y]).toEqual(['dev-1', 'dev-1']);
    expect(await createWatermelonDeviceIdStore(async () => db, newId).get()).toBe('dev-1');
    expect(n).toBe(1);
  });
  it('giá trị hỏng thì sinh lại', async () => {
    const db = createTestDatabase();
    await db.localStorage.set(DEVICE_ID_KEY, 42);
    expect(await createWatermelonDeviceIdStore(async () => db, () => 'new').get()).toBe('new');
    expect(await db.localStorage.get(DEVICE_ID_KEY)).toBe('new');
  });
});
