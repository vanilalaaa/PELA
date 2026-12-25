import { Q, type Database, type Model } from '@nozbe/watermelondb';
import type { Outbox } from '../../../core/infrastructure/database/models';
import { DRAFT_ENTITY, prepareDraftOutbox, upsertPayload } from '../../writing/infrastructure/draftOutbox';
import { DRAFT_COPY_KEPT, decideDraftPull, draftHash, type DraftAck } from '../application/draftSync';
import type { ApplyPageInput } from '../application/syncPull';
import type { SyncRejectionStore } from '../application/syncRejections';
import { readDraftAcks, updateDraftAcks } from './WatermelonDraftAcks';
import { readDraftSweep, writeDraftSweep, type DraftSweep } from './WatermelonDraftSweep';
import { toRawColumns } from './syncRowMapper';

type RawRecord = Model & { _raw: Record<string, unknown> };
type IncomingDraft = ApplyPageInput['page']['changes']['writingDraft']['updated'][number];

export interface DraftPullOptions {
  newId(): string;
  now(): Date;
  /** Nơi ghi thông báo "đã giữ bản trên máy thành nháp riêng". */
  notices: SyncRejectionStore;
}

const TABLE = 'writing_draft';
/** Dòng outbox chưa có kết quả cuối: nháp đó không bị pull ghi đè hay xóa. */
const UNSETTLED = ['pending', 'failed', 'syncing', 'rejected'];

const promptJsonOf = (r: IncomingDraft): string | null =>
  r.promptSource === 'freeform'
    ? null
    : JSON.stringify({
        promptSource: r.promptSource,
        questionId: r.promptQuestionId ?? null,
        ragCacheId: r.ragCacheId ?? null,
        promptText: r.promptText ?? '',
        cacheHit: false,
        taskType: null,
        minWords: null,
        maxWords: null,
      });

const parsePrompt = (json: unknown) => {
  if (typeof json !== 'string' || !json) return null;
  try {
    return JSON.parse(json) as Parameters<typeof upsertPayload>[0]['prompt'];
  } catch {
    return null;
  }
};

/**
 * Áp bảng `writingDraft` của một trang pull cho người đang kéo (theo `decideDraftPull`): nháp còn chờ gửi giữ nguyên; nháp có
 * nội dung server chưa xác nhận mà bị đổi hoặc xóa thì giữ thành nháp riêng (kèm bản ghi outbox để gửi lên) trong cùng batch.
 * Không có `options` (chỉ trong test cũ) thì không ghi đè nháp nào cần giữ bản sao.
 *
 * Đợt kéo toàn bộ (`wipe` ở trang đầu, hết khi trang không còn `hasMore`) không gửi tombstone: nháp không xóa ngay ở trang đầu
 * mà ghi đè theo id khi các trang sau tới (giữ `quota_held`, `submission_id`), tới trang cuối mới xóa nháp không thấy trong cả
 * đợt. Trạng thái đợt lưu trên máy (`WatermelonDraftSweep`) nên đợt bị ngắt vẫn quét được khi kéo tiếp từ cursor.
 */
export async function prepareDraftRows(
  db: Database,
  input: ApplyPageInput,
  options: DraftPullOptions | undefined,
): Promise<{ ops: Model[]; after: () => Promise<void> }> {
  const { userId } = input;
  const changes = input.page.changes.writingDraft;
  const incoming = [...changes.created, ...changes.updated];
  const collection = db.get<RawRecord>(TABLE);
  // Mọi nháp của người đang kéo (vài chục dòng): để nhận nháp cũ chưa từng gửi vào outbox.
  const local = await collection.query(Q.where('user_id', userId)).fetch();
  const byId = new Map(local.map((r) => [r.id, r]));
  const outboxRows = await db
    .get<Outbox>('outbox')
    .query(Q.where('user_id', userId), Q.where('entity_table', DRAFT_ENTITY), Q.where('status', Q.oneOf(UNSETTLED)))
    .fetch();
  const pending = new Set(outboxRows.map((o) => o.entityId));
  const acks = await readDraftAcks(db, userId);
  // Trang `wipe` mở đợt mới (chụp bản đã xác nhận của từng nháp lúc này); trang khác đọc đợt đang dở, không có thì không quét.
  const round: DraftSweep | null = input.wipe
    ? { start: Object.fromEntries(local.map((r) => [r.id, acks[r.id]?.updatedAt ?? null])), seen: [] }
    : await readDraftSweep(db, userId);
  const roundEnds = round !== null && !input.page.hasMore;
  const seenInRound = new Set(round?.seen ?? []);
  const ackChanges: Record<string, DraftAck | null> = {};
  const copies: string[] = [];
  const ops: Model[] = [];

  const stateOf = (r: RawRecord | undefined) =>
    r ? { title: (r._raw.title as string | null) ?? null, text: String(r._raw.content ?? ''), submitted: r._raw.status === 'submitted' } : null;

  const keepCopy = (r: RawRecord) => {
    if (!options) return false;
    const copyId = options.newId();
    const at = options.now().getTime();
    const { id: _id, _status, _changed, ...columns } = r._raw;
    ops.push(collection.prepareCreateFromDirtyRaw({ ...columns, id: copyId, submission_id: options.newId(), status: 'draft', created_at: at, updated_at: at } as never));
    const payload = upsertPayload({ draftId: copyId, prompt: parsePrompt(r._raw.prompt_json), title: (r._raw.title as string | null) ?? null, text: String(r._raw.content ?? '') }, null);
    ops.push(prepareDraftOutbox(db, null, userId, copyId, 'upsert', payload));
    copies.push(copyId);
    return true;
  };

  const seen = new Set<string>();
  for (const row of incoming) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    seenInRound.add(row.id);
    const current = byId.get(row.id);
    const decision = decideDraftPull({ local: stateOf(current), incoming: { title: row.title ?? null, text: row.text }, ack: acks[row.id] ?? null, pending: pending.has(row.id) });
    if (!decision.apply) continue;
    if (decision.keepCopy && current && !keepCopy(current)) continue;
    const columns = toRawColumns('writingDraft', row as never, userId);
    if (current) {
      ops.push(
        current.prepareUpdate((r) => {
          const raw = (r as RawRecord)._raw;
          // Trạng thái trên máy (giữ vì hết lượt chấm) và id bài nộp không có trên server: giữ nguyên.
          const status = raw.status;
          Object.assign(raw, columns);
          if (status === 'quota_held') raw.status = status;
          if (!raw.prompt_json) raw.prompt_json = promptJsonOf(row);
        }),
      );
    } else {
      ops.push(collection.prepareCreateFromDirtyRaw({ id: row.id, ...columns, prompt_json: promptJsonOf(row), submission_id: null } as never));
    }
    ackChanges[row.id] = { updatedAt: row.updatedAt, hash: draftHash(row.title, row.text) };
  }

  const deleted = new Set(changes.deleted);
  for (const record of local) {
    if (seen.has(record.id)) continue;
    const decision = decideDraftPull({ local: stateOf(record), incoming: null, ack: acks[record.id] ?? null, pending: pending.has(record.id) });
    if (decision.adopt) {
      const payload = upsertPayload({ draftId: record.id, prompt: parsePrompt(record._raw.prompt_json), title: (record._raw.title as string | null) ?? null, text: String(record._raw.content ?? '') }, null);
      ops.push(prepareDraftOutbox(db, null, userId, record.id, 'upsert', payload));
      continue;
    }
    // Cuối đợt kéo toàn bộ: xóa nháp có từ đầu đợt mà không thấy ở trang nào. Bỏ qua nháp có bản xác nhận mới sau khi đợt bắt
    // đầu: nó vừa được gửi lên server, server có thể đã đi qua vị trí id của nó nên đợt này không gửi lại.
    const startAck = round?.start[record.id];
    const swept = roundEnds && !seenInRound.has(record.id) && startAck !== undefined && (acks[record.id]?.updatedAt ?? null) === startAck;
    if (!deleted.has(record.id) && !swept) continue;
    if (!decision.apply) continue;
    if (decision.keepCopy && !keepCopy(record)) continue;
    ops.push(record.prepareDestroyPermanently());
    ackChanges[record.id] = null;
  }

  return {
    ops,
    after: async () => {
      await updateDraftAcks(db, userId, ackChanges);
      if (round) await writeDraftSweep(db, userId, roundEnds ? null : { start: round.start, seen: [...seenInRound] });
      for (const recordId of copies) await options?.notices.add(userId, { recordId, kind: 'writing_draft', code: DRAFT_COPY_KEPT });
    },
  };
}
