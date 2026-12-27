import type { Database } from '@nozbe/watermelondb';
import type { DraftAck } from '../application/draftSync';

/** Bản server đã xác nhận của từng nháp Writing, theo người học, trong `database.localStorage`. */
export const draftAcksKey = (userId: string) => `writing.draft.acks.${userId}`;

export type DraftAcks = Record<string, DraftAck>;

export async function readDraftAcks(db: Database, userId: string): Promise<DraftAcks> {
  const raw = await db.localStorage.get<unknown>(draftAcksKey(userId));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: DraftAcks = {};
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const a = v as Partial<DraftAck> | null;
    if (a && typeof a.updatedAt === 'string' && typeof a.hash === 'number') out[id] = { updatedAt: a.updatedAt, hash: a.hash };
  }
  return out;
}

/** Ghi đè các mục trong `changes`; giá trị null thì bỏ mục đó. */
export async function updateDraftAcks(db: Database, userId: string, changes: Record<string, DraftAck | null>): Promise<void> {
  if (Object.keys(changes).length === 0) return;
  const acks = await readDraftAcks(db, userId);
  for (const [id, ack] of Object.entries(changes)) {
    if (ack) acks[id] = ack;
    else delete acks[id];
  }
  await db.localStorage.set(draftAcksKey(userId), acks);
}
