import type { Database } from '@nozbe/watermelondb';
import type { DeviceIdStore } from '../application/syncPushTypes';

export const DEVICE_ID_KEY = 'sync.deviceId';

/**
 * deviceId lưu trong `database.localStorage`, không theo người học: cùng một máy cho mọi tài khoản. Xóa dữ liệu máy
 * (xóa tài khoản, cài lại app) thì sinh id mới; server coi là máy mới, chưa có mốc K36.
 */
export function createWatermelonDeviceIdStore(getDatabase: () => Promise<Database>, newId: () => string): DeviceIdStore {
  let cached: Promise<string> | null = null;
  const load = async () => {
    const db = await getDatabase();
    const saved = await db.localStorage.get<unknown>(DEVICE_ID_KEY);
    if (typeof saved === 'string' && saved.length >= 1 && saved.length <= 100) return saved;
    const id = newId();
    await db.localStorage.set(DEVICE_ID_KEY, id);
    return id;
  };
  return {
    get() {
      cached ??= load().catch((e: unknown) => {
        cached = null;
        throw e;
      });
      return cached;
    },
  };
}
