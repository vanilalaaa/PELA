import { Q, type Database, type Model } from '@nozbe/watermelondb';
import type { ApplyPageInput, SyncLocalStore, SyncPullState } from '../application/syncPull';
import type { LocalRoadmap, LocalTopic } from '../application/lessonPrefetch';
import type { SyncTableName } from '../application/syncPullTypes';
import { LOCAL_TABLE, toRawColumns } from './syncRowMapper';
import { prepareDraftRows, type DraftPullOptions } from './draftPull';

/** Trạng thái pull (người sở hữu dữ liệu đồng bộ trên máy, cursor, config) trong `database.localStorage`. */
export const SYNC_PULL_STATE_KEY = 'sync.pull.state';

type RawRecord = Model & { _raw: Record<string, unknown> };

function isState(value: unknown): value is SyncPullState {
  const v = value as SyncPullState | null;
  return !!v && typeof v.userId === 'string' && typeof v.cursor === 'string' && (v.config === null || typeof v.config === 'object');
}

export function createWatermelonSyncStore(getDatabase: () => Promise<Database>, drafts?: DraftPullOptions): SyncLocalStore {
  async function prepare(database: Database, table: SyncTableName, input: ApplyPageInput): Promise<Model[]> {
    const changes = input.page.changes[table];
    const keep = input.protectedIds[table] ?? new Set<string>();
    const incoming = [...changes.created, ...changes.updated] as { id: string }[];
    const collection = database.get<RawRecord>(LOCAL_TABLE[table]);
    const ids = [...incoming.map((r) => r.id), ...changes.deleted];
    const existing = input.wipe ? await collection.query().fetch() : ids.length ? await collection.query(Q.where('id', Q.oneOf(ids))).fetch() : [];
    const byId = new Map(existing.map((r) => [r.id, r]));
    const touched = new Set<string>();
    const ops: Model[] = [];
    for (const row of incoming) {
      if (keep.has(row.id) || touched.has(row.id)) continue;
      touched.add(row.id);
      const columns = toRawColumns(table, row as never, input.userId);
      const current = byId.get(row.id);
      if (current) {
        ops.push(current.prepareUpdate((r) => Object.assign((r as RawRecord)._raw, columns)));
      } else {
        ops.push(collection.prepareCreateFromDirtyRaw({ id: row.id, ...columns }));
      }
    }
    const deleted = new Set(changes.deleted);
    for (const record of existing) {
      if (touched.has(record.id) || keep.has(record.id)) continue;
      if (input.wipe || deleted.has(record.id)) ops.push(record.prepareDestroyPermanently());
    }
    return ops;
  }

  return {
    async readState() {
      const value = await (await getDatabase()).localStorage.get<unknown>(SYNC_PULL_STATE_KEY);
      return isState(value) ? value : null;
    },
    async applyPage(input) {
      const database = await getDatabase();
      let after: (() => Promise<void>) | null = null;
      await database.write(async () => {
        const ops: Model[] = [];
        for (const table of input.tables) {
          if (table === 'writingDraft') {
            const d = await prepareDraftRows(database, input, drafts);
            ops.push(...d.ops);
            after = d.after;
          } else ops.push(...(await prepare(database, table, input)));
        }
        if (ops.length) await database.batch(ops);
      });
      // Bản đã xác nhận và thông báo giữ bản sao ghi sau batch: thiếu ack chỉ làm lần gửi sau báo `conflict`, không mất nội dung.
      await (after as (() => Promise<void>) | null)?.();
      await database.localStorage.set(SYNC_PULL_STATE_KEY, input.next);
    },
    async writeState(state) {
      await (await getDatabase()).localStorage.set(SYNC_PULL_STATE_KEY, state);
    },
  };
}

/** Topic, Lesson và tiến độ đã kéo về máy, để chọn bài tải sẵn (lessonPrefetch.ts). */
export function createWatermelonLocalRoadmap(getDatabase: () => Promise<Database>): (userId: string) => Promise<LocalRoadmap> {
  return async (userId) => {
    const database = await getDatabase();
    const rows = async (table: string, ...where: Q.Clause[]) => (await database.get<RawRecord>(table).query(...where).fetch()).map((r) => r._raw);
    const [topics, topicProgress, lessons, lessonProgress] = await Promise.all([
      rows('topic'),
      rows('topic_progress', Q.where('user_id', userId)),
      rows('lesson'),
      rows('lesson_progress', Q.where('user_id', userId)),
    ]);
    const topicStatus = new Map(topicProgress.map((p) => [String(p.topic_id), p.status as LocalTopic['status']]));
    const done = new Set(lessonProgress.filter((p) => p.status === 'completed').map((p) => String(p.lesson_id)));
    return {
      topics: topics.map((t) => ({ topicId: String(t.id), orderIndex: Number(t.order_index), status: topicStatus.get(String(t.id)) ?? null })),
      lessons: lessons.map((l) => ({ lessonId: String(l.id), topicId: String(l.topic_id), orderIndex: Number(l.order_index), completed: done.has(String(l.id)) })),
    };
  };
}
