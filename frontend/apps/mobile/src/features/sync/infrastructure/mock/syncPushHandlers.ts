import { fail, reply, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { adoptOfflineChallenge } from '../../../challenge/infrastructure/mock/challengeHandlers';
import { writingDraftModel } from '../../../writing/infrastructure/mock/writingDraftModel';
import { removeHeldWritingSubmission } from '../../../writing/infrastructure/mock/writingHandlers';
import { learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { SYNC_PUSH_BATCH_MAX, type SyncPushRecord, type SyncRecordOutcome, type SyncRecordResult } from '../../application/syncPushTypes';

/**
 * `POST /sync/push` của server giả, hành vi như `SyncPushService` của backend (ADR 0014): mỗi bản ghi đi qua đúng endpoint
 * giả tương ứng (cùng luật, cùng mã lỗi), theo thứ tự; một bản ghi hỏng không ảnh hưởng bản khác.
 * - Đã ghi ở lần gửi trước (cùng khóa chống trùng) → `duplicate`; Challenge đã hoàn thành (409 ALREADY_COMPLETED) → `duplicate`.
 * - Lỗi 429/503 của endpoint → `rejected` với `retryable = true`; 5xx khác → `INTERNAL_ERROR` retryable; lỗi khác → không retryable.
 * - Lesson, Challenge có `completedAt` cũ hơn 3 ngày → `OFFLINE_SESSION_EXPIRED`; ở tương lai quá 5 phút: Challenge
 *   `OFFLINE_SESSION_INVALID`, Lesson dùng giờ server (K36).
 * - Quá 50 bản ghi hoặc trùng id trong lô → 422 cả lô.
 * - Challenge sinh offline (`offlineSession`): dựng lại phiên như `OfflineSessions` (sai → `OFFLINE_SESSION_INVALID`), rồi chấm
 *   như phiên của server.
 * - Nháp Writing như `SyncPushService.draft`: tạo, ghi đè, `duplicate` khi cùng nội dung, `conflict` khi server có bản mới hơn
 *   `baseUpdatedAt` (K31); `outcome.updatedAt` là giờ server của bản đã ghi. Xóa như `WritingDraftService.delete`: nháp, hoặc
 *   bài giữ lại vì hết lượt (status draft), → xóa, `accepted`; không có thì `duplicate`, trừ khi id đó đã là bài nộp của chính
 *   người này → `DRAFT_ALREADY_SUBMITTED` {status}.
 */

const OFFLINE_MAX_AGE_MS = 3 * 86_400_000;
const CLOCK_SKEW_MS = 5 * 60_000;

/** Lỗi tiêm theo kind, để test và DevUiKit thử từng số phận. */
export const SYNC_PUSH_SCENARIOS = {
  retryable: 'sync.push.retryable',
} as const;

interface PushState {
  /** Khóa chống trùng đã ghi: `kind:key`. */
  seen: Record<string, true>;
}

type Routed = { method: 'POST'; path: string; body: unknown; key: string };

function route(record: SyncPushRecord, completedAt: string | null): Routed | null {
  switch (record.kind) {
    case 'lesson_answers': {
      const { lessonId, ...body } = record.payload;
      return { method: 'POST', path: `/lessons/${lessonId}/complete`, body: { ...body, completedAt }, key: record.payload.sessionId };
    }
    case 'challenge_answers':
      return { method: 'POST', path: `/challenge/${record.payload.sessionId}/complete`, body: { answers: record.payload.answers }, key: record.payload.sessionId };
    case 'listening_answers':
      return { method: 'POST', path: '/practice/listening/sessions', body: record.payload, key: record.payload.sessionId };
    case 'app_report':
      return { method: 'POST', path: '/app-reports', body: record.payload, key: record.payload.reportId };
    default:
      return null;
  }
}

function outcomeOf(kind: SyncPushRecord['kind'], body: Record<string, unknown>): SyncRecordOutcome | null {
  const n = (k: string) => (typeof body[k] === 'number' ? (body[k] as number) : undefined);
  switch (kind) {
    case 'lesson_answers':
    case 'challenge_answers':
      return {
        correctCount: n('correctCount'),
        totalCount: n('totalCount'),
        starsEarned: n('starsEarned'),
        starsAdded: n('starsAdded') ?? n('starsEarned'),
        streakCounted: true,
        newBadgeIds: (body.newBadgeIds as string[] | undefined) ?? [],
        unlockedTopicIds: (body.unlockedTopicIds as string[] | undefined) ?? [],
      };
    case 'listening_answers':
      return { correctCount: n('correctCount'), totalCount: n('totalQuestions'), starsEarned: n('stars') ?? n('starsEarned'), starsAdded: n('starsAdded') };
    default:
      return null;
  }
}

export function registerSyncPushHandlers(server: FakeServer): void {
  const state = server.slice<PushState>('syncPush', () => ({ seen: {} }));
  const stats = learnerStats(server);
  const drafts = writingDraftModel(server);
  server.defineScenario({ id: SYNC_PUSH_SCENARIOS.retryable, description: 'Đồng bộ: mọi bản ghi bị từ chối tạm thời (thử lại sau)' });

  server.on('POST /sync/push', async (req) => {
    const userId = req.userId!;
    const body = (req.body ?? {}) as { deviceId?: unknown; records?: unknown; hasMore?: unknown };
    const records = Array.isArray(body.records) ? (body.records as SyncPushRecord[]) : null;
    if (typeof body.deviceId !== 'string' || body.deviceId.length < 1 || body.deviceId.length > 100 || !records || typeof body.hasMore !== 'boolean') {
      return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'body', message: 'invalid push request' }] });
    }
    if (records.length > SYNC_PUSH_BATCH_MAX) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'records', message: `at most ${SYNC_PUSH_BATCH_MAX} records per batch` }] });
    if (new Set(records.map((r) => r.id)).size !== records.length) return fail(422, 'VALIDATION_FAILED', { details: [{ field: 'records.id', message: 'id must be unique in the batch' }] });

    const startedAt = new Date(server.now()).toISOString();
    const auth = req.headers.get('Authorization') ?? '';
    const results: SyncRecordResult[] = [];
    for (const record of records) {
      const rejected = (code: string, retryable: boolean, details: unknown = null): SyncRecordResult => ({
        id: record.id,
        kind: record.kind,
        status: 'rejected',
        outcome: null,
        error: { code, message: code, details, retryable },
      });
      if (server.isScenario(SYNC_PUSH_SCENARIOS.retryable)) {
        results.push(rejected('SERVICE_UNAVAILABLE', true));
        continue;
      }
      let completedAt: string | null = null;
      if (record.kind === 'lesson_answers' || record.kind === 'challenge_answers') {
        const at = Date.parse(record.payload.completedAt);
        if (Number.isNaN(at)) {
          results.push(rejected('VALIDATION_FAILED', false, [{ field: 'payload.completedAt' }]));
          continue;
        }
        if (at < server.now() - OFFLINE_MAX_AGE_MS) {
          results.push(rejected('OFFLINE_SESSION_EXPIRED', false));
          continue;
        }
        const future = at > server.now() + CLOCK_SKEW_MS;
        if (future && record.kind === 'challenge_answers') {
          results.push(rejected('OFFLINE_SESSION_INVALID', false));
          continue;
        }
        completedAt = future ? null : record.payload.completedAt;
      }
      if (record.kind === 'challenge_answers' && record.payload.offlineSession) {
        const invalid = adoptOfflineChallenge(server, userId, record.payload.sessionId, record.payload.offlineSession, record.payload.completedAt);
        if (invalid) {
          results.push(rejected('OFFLINE_SESSION_INVALID', false, invalid));
          continue;
        }
      }
      if (record.kind === 'writing_draft') {
        // Như WritingDraftService: id đã là bài nộp (không còn là nháp) thì không lưu nháp vào đó.
        if (!drafts.has(userId, record.payload.draftId)) {
          const sub = await server.fetch(`${server.baseUrl}/practice/writing/submissions/${record.payload.draftId}`, { headers: { Authorization: auth } });
          const found = sub.ok ? ((await sub.json().catch(() => ({}))) as { status?: string }) : null;
          if (found?.status && found.status !== 'draft') {
            results.push(rejected('DRAFT_ALREADY_SUBMITTED', false, { status: found.status }));
            continue;
          }
        }
        const w = drafts.upsert(userId, record.payload);
        if (w.kind === 'ok') results.push({ id: record.id, kind: record.kind, status: w.status, outcome: { updatedAt: w.updatedAt }, error: null });
        else results.push(rejected(w.code, false, w.details ?? null));
        continue;
      }
      if (record.kind === 'writing_draft_delete') {
        const draftId = record.payload.draftId;
        // Bài giữ lại vì hết lượt (status draft) vẫn là nháp ở backend: xóa luôn, `accepted`.
        // Bài giữ vì 429 nằm ở cả bảng nháp và danh sách bài nộp của server giả (một dòng ở backend): xóa cả hai.
        // API-90: có `baseUpdatedAt` mà bản server mới hơn thì vẫn xóa, giữ bản server ở `sync_conflict`, trả `conflict`.
        const fromDrafts = drafts.syncDelete(userId, draftId, record.payload.baseUpdatedAt);
        const fromHeld = removeHeldWritingSubmission(server, userId, draftId);
        const removed = fromDrafts !== 'notFound' || fromHeld;
        if (!removed) {
          const sub = await server.fetch(`${server.baseUrl}/practice/writing/submissions/${draftId}`, { headers: { Authorization: auth } });
          const found = sub.ok ? ((await sub.json().catch(() => ({}))) as { status?: string }) : null;
          if (found?.status && found.status !== 'draft') {
            results.push(rejected('DRAFT_ALREADY_SUBMITTED', false, { status: found.status }));
            continue;
          }
        }
        results.push({ id: record.id, kind: record.kind, status: fromDrafts === 'conflict' ? 'conflict' : removed ? 'accepted' : 'duplicate', outcome: null, error: null });
        continue;
      }
      const target = route(record, completedAt);
      if (!target) {
        results.push(rejected('UNKNOWN_RECORD_KIND', false));
        continue;
      }
      const seenKey = `${record.kind}:${target.key}`;
      const duplicate = state.get().seen[seenKey] === true;
      const res = await server.fetch(`${server.baseUrl}${target.path}`, {
        method: target.method,
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify(target.body),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { code: string; message: string; details?: unknown } };
      if (res.ok) {
        const s = state.get();
        s.seen[seenKey] = true;
        state.set(s);
        const again = duplicate || json.duplicate === true || json.alreadyCompleted === true;
        const outcome = outcomeOf(record.kind, json);
        results.push({ id: record.id, kind: record.kind, status: again ? 'duplicate' : 'accepted', outcome: again && outcome ? { ...outcome, starsAdded: 0, streakCounted: undefined } : outcome, error: null });
        continue;
      }
      const code = json.error?.code ?? `HTTP_${res.status}`;
      if (res.status === 409 && code === 'ALREADY_COMPLETED') {
        const d = (json.error?.details ?? {}) as Record<string, unknown>;
        results.push({ id: record.id, kind: record.kind, status: 'duplicate', outcome: { ...outcomeOf(record.kind, d), starsAdded: 0, streakCounted: undefined }, error: null });
        continue;
      }
      if (res.status === 429 || res.status === 503) results.push(rejected(code, true, json.error?.details ?? null));
      else if (res.status >= 500) results.push(rejected('INTERNAL_ERROR', true));
      else results.push(rejected(code, false, json.error?.details ?? null));
    }

    const synced = results.filter((r) => r.status !== 'rejected').length;
    const streak = stats.streak(userId);
    return reply(200, {
      syncId: server.nextId('5c000000'),
      status: synced === results.length ? 'success' : synced === 0 ? 'failed' : 'partial',
      recordsSynced: synced,
      syncStartedAt: startedAt,
      syncCompletedAt: new Date(server.now()).toISOString(),
      results,
      canonical: { starTotal: stats.totals(userId).starTotal, currentStreak: streak.currentStreak, longestStreak: streak.longestStreak, lastActiveDate: streak.lastActiveDate },
    });
  });
}
