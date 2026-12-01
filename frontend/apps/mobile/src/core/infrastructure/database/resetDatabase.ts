import type { Database } from '@nozbe/watermelondb';

/**
 * Xóa sạch WatermelonDB: mọi bảng (gồm outbox) và localStorage (ảnh chụp, nháp, tiến độ dở). Dùng khi xóa tài khoản (BR-33).
 * Không dùng record cũ sau khi gọi.
 */
export async function resetLocalDatabase(database: Database): Promise<void> {
  await database.write(async () => {
    await database.unsafeResetDatabase();
  });
}
