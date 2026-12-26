import type { OutboxFate } from '../../../core/application/outboxFate';
import type { ChallengeSubmission } from '../../challenge/application/challengeSession';
import type { LessonSubmitInput } from '../../lesson/application/types';
import type { ListeningSubmitInput } from '../../listening/application/types';
import type { AppReportInput } from '../../settings/application/types';
import type { SyncOutbox } from './syncPush';
import type { SyncRejectionStore } from './syncRejections';
import { DRAFT_ALREADY_SUBMITTED, type DraftDeletePayload, type DraftUpsertPayload } from './draftSync';
import type { SyncPushRecord } from './syncPushTypes';

/** Một dòng bảng `outbox` (đã đọc ra), đủ để dựng bản ghi `POST /sync/push`. */
export interface OutboxRow {
  /** Id bản ghi push (UUID, ổn định qua các lần gửi lại). */
  id: string;
  entityTable: string;
  /** `create`/`update`/`delete`; nháp Writing dùng `delete` cho `writing_draft_delete`. Vắng = `create`. */
  operation?: string;
  /** ISO 8601, giờ thiết bị lúc ghi. */
  createdAt: string;
  payload: unknown;
}

/** `entity_table` của từng tính năng trong bảng outbox. */
export const OUTBOX_ENTITY = {
  lesson: 'lesson_session',
  challenge: 'challenge_session',
  listening: 'listening_session',
  report: 'app_report',
  writingDraft: 'writing_draft',
} as const;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const hasAnswers = (p: Record<string, unknown>) => typeof p.sessionId === 'string' && Array.isArray(p.answers);

/**
 * Dựng bản ghi push từ một dòng outbox (Bảng 4.5, ADR 0014); `id` của bản ghi là `row.id`. Payload hỏng hoặc loại lạ
 * thì trả null: dòng đó ở lại outbox, không gửi và không xoá.
 */
export function toSyncRecord(row: OutboxRow): SyncPushRecord | null {
  const p = row.payload;
  if (!isObject(p)) return null;
  const base = { id: row.id, createdAt: row.createdAt };
  switch (row.entityTable) {
    case OUTBOX_ENTITY.lesson: {
      if (!hasAnswers(p) || typeof p.lessonId !== 'string') return null;
      const input = p as unknown as LessonSubmitInput;
      return {
        ...base,
        kind: 'lesson_answers',
        payload: {
          sessionId: input.sessionId,
          lessonId: input.lessonId,
          startedAt: input.startedAt,
          completedAt: input.completedAt ?? row.createdAt,
          answers: input.answers.map((a) => ({ questionId: a.questionId, answer: a.answer, answeredAt: a.answeredAt, attemptNo: a.attemptNo })),
        },
      };
    }
    case OUTBOX_ENTITY.challenge: {
      if (!hasAnswers(p)) return null;
      const s = p as unknown as ChallengeSubmission;
      return { ...base, kind: 'challenge_answers', payload: { sessionId: s.sessionId, answers: s.answers, completedAt: row.createdAt, offlineSession: s.offlineSession ?? null } };
    }
    case OUTBOX_ENTITY.listening: {
      if (!Array.isArray(p.answers) || typeof p.sessionId !== 'string') return null;
      return { ...base, kind: 'listening_answers', payload: p as unknown as ListeningSubmitInput };
    }
    case OUTBOX_ENTITY.report: {
      if (typeof p.reportId !== 'string') return null;
      return { ...base, kind: 'app_report', payload: p as unknown as AppReportInput };
    }
    case OUTBOX_ENTITY.writingDraft: {
      if (typeof p.draftId !== 'string') return null;
      if (row.operation === 'delete') {
        // API-90: chỉ gửi `baseUpdatedAt` khi máy đã có bản server xác nhận
        const baseUpdatedAt = typeof p.baseUpdatedAt === 'string' ? p.baseUpdatedAt : null;
        return { ...base, kind: 'writing_draft_delete', payload: baseUpdatedAt ? { draftId: p.draftId, baseUpdatedAt } : { draftId: p.draftId } };
      }
      if (typeof p.text !== 'string') return null;
      const d = p as unknown as DraftUpsertPayload;
      return {
        ...base,
        kind: 'writing_draft',
        payload: {
          draftId: d.draftId,
          promptSource: d.promptSource,
          promptQuestionId: d.promptQuestionId,
          ragCacheId: d.ragCacheId,
          title: d.title,
          text: d.text,
          baseUpdatedAt: d.baseUpdatedAt ?? null,
        },
      };
    }
    default:
      return null;
  }
}

/** Nơi mỗi tính năng nhận số phận bản ghi của mình (use case `applySyncFate` tương ứng). */
export interface SyncFateHandlers {
  lesson(userId: string, input: LessonSubmitInput, fate: OutboxFate): Promise<void>;
  challenge(userId: string, submission: ChallengeSubmission, fate: OutboxFate): Promise<void>;
  listening(userId: string, input: ListeningSubmitInput, fate: OutboxFate): Promise<void>;
  report(userId: string, input: AppReportInput, fate: OutboxFate): Promise<void>;
  /** Nháp Writing: nội dung đã gửi (`writing_draft`) hoặc lệnh xóa (`writing_draft_delete`). */
  writingDraft(userId: string, sent: { op: 'upsert'; payload: DraftUpsertPayload } | { op: 'delete'; payload: DraftDeletePayload }, fate: OutboxFate): Promise<void>;
}

/** Chuyển số phận về đúng tính năng; loại lạ thì bỏ qua để bản ghi còn nguyên. */
export async function settleRecord(handlers: SyncFateHandlers, userId: string, record: SyncPushRecord, fate: OutboxFate): Promise<void> {
  switch (record.kind) {
    case 'lesson_answers':
      return handlers.lesson(userId, record.payload as unknown as LessonSubmitInput, fate);
    case 'challenge_answers':
      return handlers.challenge(userId, { sessionId: record.payload.sessionId, answers: record.payload.answers } as ChallengeSubmission, fate);
    case 'listening_answers':
      return handlers.listening(userId, record.payload as unknown as ListeningSubmitInput, fate);
    case 'app_report':
      return handlers.report(userId, record.payload as unknown as AppReportInput, fate);
    case 'writing_draft':
      return handlers.writingDraft(userId, { op: 'upsert', payload: record.payload as unknown as DraftUpsertPayload }, fate);
    case 'writing_draft_delete':
      return handlers.writingDraft(userId, { op: 'delete', payload: record.payload }, fate);
    default:
      return undefined;
  }
}

const silentDrop = (record: SyncPushRecord, code: string) =>
  record.kind === 'writing_draft_delete' || (record.kind === 'writing_draft' && code === DRAFT_ALREADY_SUBMITTED);

/**
 * `SyncOutbox` từ nguồn dòng outbox (cũ trước) và các tính năng nhận số phận. Bản ghi bị từ chối hẳn được ghi vào `rejections`
 * trước, rồi tính năng mới được xóa; ghi thông báo lỗi thì không chuyển số phận, bản ghi ở lại outbox và lần sau server lại từ
 * chối, lại báo. Không bao giờ xóa âm thầm.
 */
export function createSyncOutbox(rows: (userId: string) => Promise<OutboxRow[]>, handlers: SyncFateHandlers, rejections: SyncRejectionStore): SyncOutbox {
  return {
    pending: async (userId) => (await rows(userId)).map(toSyncRecord).filter((r): r is SyncPushRecord => r !== null),
    async settle(userId, record, fate) {
      // Lệnh xóa nháp bị từ chối (nháp không còn hoặc không phải của mình) không làm mất gì của người học: không cần báo.
      // Lưu nháp vào id đã là bài nộp (mất phản hồi lúc nộp): bài đã nộp, nháp được đổi thành bản chụp; cũng không báo.
      if (fate.kind === 'drop' && !silentDrop(record, fate.code)) await rejections.add(userId, { recordId: record.id, kind: record.kind, code: fate.code });
      await settleRecord(handlers, userId, record, fate);
    },
  };
}
