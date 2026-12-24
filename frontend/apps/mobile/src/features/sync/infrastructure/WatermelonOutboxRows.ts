import { Q, type Database } from '@nozbe/watermelondb';
import { Outbox } from '../../../core/infrastructure/database/models';
import { OUTBOX_ENTITY, type OutboxRow } from '../application/outboxRecords';

/**
 * Dòng outbox còn phải gửi của người học (pending, failed), cũ trước, cho mọi tính năng có outbox. Dòng đã đồng bộ hoặc bị từ
 * chối không gửi lại. `id` là `entity_id` (sessionId hoặc reportId, UUID do client hoặc server sinh): id dòng của WatermelonDB
 * không phải UUID như hợp đồng push đòi, còn `entity_id` thì duy nhất theo bản ghi và giữ nguyên qua các lần gửi lại.
 */
export function createWatermelonOutboxRows(getDatabase: () => Promise<Database>): (userId: string) => Promise<OutboxRow[]> {
  return async (userId) => {
    const db = await getDatabase();
    const rows = await db
      .get<Outbox>('outbox')
      .query(
        Q.where('user_id', userId),
        Q.where('entity_table', Q.oneOf(Object.values(OUTBOX_ENTITY))),
        Q.where('status', Q.oneOf(['pending', 'failed'])),
        Q.sortBy('created_at', Q.asc),
      )
      .fetch();
    return rows.map((r) => ({ id: r.entityId, entityTable: r.entityTable, operation: r.operation, createdAt: new Date(r.createdAt).toISOString(), payload: r.payload }));
  };
}
