import type { OutboxFate } from '../../../core/application/outboxFate';
import type { AudioPrefetchPort } from '../../../core/application/audio';
import type { IdGeneratorPort } from '../../../core/application/idGenerator';
import type { LessonRepository } from './LessonRepository';
import type { LessonContentCache, LessonOutbox, LessonProgressStore } from './LessonStores';
import {
  firstTryScore,
  parseLessonSession,
  provisionalStars,
  startSession,
  toSubmitInput,
  type LessonSessionState,
} from './lessonSession';
import type { LessonContent, LessonResult, LessonSubmitInput } from './types';

/** Server từ chối hẳn bài nộp quá hạn (K36): báo người học, không gửi lại. */
const OFFLINE_SESSION_EXPIRED = 'OFFLINE_SESSION_EXPIRED';
/** 422 `LESSON_INCOMPLETE`: còn câu chưa qua. Mọi 422 khác cũng là lỗi vĩnh viễn (gửi lại cùng đáp án vẫn bị từ chối). */
const LESSON_INCOMPLETE = 'LESSON_INCOMPLETE';

/** `locked`: LESSON_LOCKED (bài chưa mở); `notFound`: 404 (bài không còn). */
export type OpenError = 'offline' | 'network' | 'locked' | 'notFound' | 'unknown';

export interface OpenedLesson {
  content: LessonContent;
  /** Phiên dở trên máy (học tiếp) hoặc phiên mới. */
  session: LessonSessionState;
  resumed: boolean;
}

export interface FinishedLesson {
  sessionId: string;
  correct: number;
  total: number;
  provisionalStars: number;
  /** null khi chưa có kết quả server (offline hoặc nộp lỗi): còn trong outbox. */
  server: LessonResult | null;
}

export interface LessonUseCases {
  open(userId: string, lessonId: string, online: boolean): Promise<OpenedLesson>;
  /** Tải sẵn nội dung để học offline (vd. bài "Tiếp tục học"). Lỗi bỏ qua. */
  prefetch(userId: string, lessonId: string): Promise<LessonContent | null>;
  /** Máy đã có nội dung bài (đã mở hoặc đã tải sẵn). */
  hasContent(userId: string, lessonId: string): Promise<boolean>;
  saveProgress(userId: string, state: LessonSessionState): Promise<void>;
  /** Ghi outbox, xoá phiên dở; online thì nộp ngay. */
  finish(userId: string, content: LessonContent, state: LessonSessionState, online: boolean): Promise<FinishedLesson>;
  /**
   * Ghi số phận của một bài trong outbox sau `POST /sync/push` (UC-14): xong thì lưu kết quả chuẩn của server (BR-23) và
   * báo `onSynced`; quá hạn thì bỏ và báo `onExpired`; bị từ chối thì ngừng gửi và báo `onRejected`; lỗi tạm thì giữ lại.
   */
  applySyncFate(userId: string, input: LessonSubmitInput, fate: OutboxFate): Promise<void>;
  /** Nghe bài vừa có kết quả chuẩn từ server; trả hàm huỷ. */
  onSynced(listener: (sessionId: string, result: LessonResult) => void): () => void;
  /** Nghe bài bị bỏ vì nộp quá hạn; trả hàm huỷ. */
  onExpired(listener: (sessionId: string) => void): () => void;
  /** Nghe bài bị server từ chối vì chưa làm đủ câu (LESSON_INCOMPLETE): không gửi lại nữa; trả hàm huỷ. */
  onRejected(listener: (sessionId: string) => void): () => void;
  /** Bài đã bị từ chối vì chưa làm đủ câu (đọc lại khi mở màn kết quả sau khi nộp). */
  isRejected(userId: string, sessionId: string): Promise<boolean>;
  /** Số bài học còn trong outbox chưa đồng bộ (cảnh báo khi đăng xuất, BR-13). */
  pendingCount(userId: string): Promise<number>;
  result(userId: string, sessionId: string): Promise<LessonResult | null>;
  /** Tiến độ phiên dở trên máy theo bài (vòng tiến độ ở Roadmap khi offline). Bài không có phiên dở thì bỏ. */
  localProgress(userId: string, lessonIds: readonly string[]): Promise<Record<string, { passed: number; total: number }>>;
}

export function errorKind(e: unknown): OpenError {
  const err = e as { status?: number; code?: string } | null;
  if (err?.status === 0) return 'network';
  if (err?.code === 'LESSON_LOCKED') return 'locked';
  if (err?.status === 404 || err?.code === 'LESSON_NOT_FOUND') return 'notFound';
  return 'unknown';
}

export class LessonOpenError extends Error {
  constructor(readonly kind: OpenError) {
    super(`Lesson open failed: ${kind}`);
  }
}

/** Khuôn nội dung trong cache; khuôn cũ/hỏng → null. */
export function parseLessonContent(raw: unknown, lessonId: string): LessonContent | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<LessonContent>;
  if (c.lessonId !== lessonId || !Array.isArray(c.items) || !Array.isArray(c.starBands)) return null;
  return c as LessonContent;
}

export function createLessonUseCases(
  repo: LessonRepository,
  stores: { content: LessonContentCache; progress: LessonProgressStore; outbox: LessonOutbox },
  ids: IdGeneratorPort,
  now: () => Date,
  audio: AudioPrefetchPort = { prefetch: async () => undefined },
): LessonUseCases {
  const cached = async (userId: string, lessonId: string) =>
    parseLessonContent(await stores.content.load(userId, lessonId).catch(() => null), lessonId);

  const expiredListeners = new Set<(sessionId: string) => void>();
  const syncedListeners = new Set<(sessionId: string, result: LessonResult) => void>();
  const rejectedListeners = new Set<(sessionId: string) => void>();
  const submitFailed = async (userId: string, sessionId: string, e: unknown) => {
    const code = String((e as { code?: string } | null)?.code ?? 'ERROR');
    const status = (e as { status?: number } | null)?.status;
    if (code !== OFFLINE_SESSION_EXPIRED && (code === LESSON_INCOMPLETE || status === 422)) {
      await stores.outbox.markRejected(userId, sessionId, code).catch(() => undefined);
      rejectedListeners.forEach((listener) => listener(sessionId));
      return;
    }
    if (code !== OFFLINE_SESSION_EXPIRED) {
      await stores.outbox.markFailed(userId, sessionId, code).catch(() => undefined);
      return;
    }
    await stores.outbox.discard(userId, sessionId).catch(() => undefined);
    expiredListeners.forEach((listener) => listener(sessionId));
  };

  const fetchAndCache = async (userId: string, lessonId: string) => {
    const content = await repo.getLesson(lessonId);
    await stores.content.save(userId, content).catch(() => undefined);
    return content;
  };

  return {
    async open(userId, lessonId, online) {
      let content = await cached(userId, lessonId);
      // Phiên dở cần đúng bản nội dung đã dùng; không có phiên dở thì ưu tiên bản mới nhất.
      const raw = content ? await stores.progress.load(userId, lessonId).catch(() => null) : null;
      const saved = content ? parseLessonSession(raw, content) : null;
      if (saved && content) return { content, session: saved, resumed: true };
      if (online) {
        try {
          content = await fetchAndCache(userId, lessonId);
        } catch (e) {
          if (!content) throw new LessonOpenError(errorKind(e));
        }
      }
      if (!content) throw new LessonOpenError('offline');
      const session = startSession(content, ids.newId(), now().toISOString());
      await stores.progress.save(userId, lessonId, session).catch(() => undefined);
      return { content, session, resumed: false };
    },
    async prefetch(userId, lessonId) {
      try {
        const content = await fetchAndCache(userId, lessonId);
        // Câu nghe: tải sẵn audio để học offline.
        const urls = content.items.flatMap((i) => (i.kind === 'question' && i.audioUrl ? [i.audioUrl] : []));
        await audio.prefetch(urls).catch(() => undefined);
        return content;
      } catch {
        return null;
      }
    },
    hasContent: async (userId, lessonId) => (await cached(userId, lessonId)) !== null,
    saveProgress: (userId, state) => stores.progress.save(userId, state.lessonId, state).catch(() => undefined),
    async finish(userId, content, state, online) {
      const input = toSubmitInput(state, now().toISOString());
      await stores.outbox.enqueue(userId, input);
      await stores.progress.clear(userId, state.lessonId).catch(() => undefined);
      const score = firstTryScore(state, content);
      const base = { sessionId: state.sessionId, correct: score.correct, total: score.total, provisionalStars: provisionalStars(state, content) };
      if (!online) return { ...base, server: null };
      try {
        // Đang có mạng: dùng giờ server, để máy sai giờ không bị coi là nộp quá hạn (K36).
        const server = await repo.submit({ ...input, completedAt: null });
        await stores.outbox.markSynced(userId, input.sessionId, server).catch(() => undefined);
        return { ...base, server };
      } catch (e) {
        await submitFailed(userId, input.sessionId, e);
        return { ...base, server: null };
      }
    },
    async applySyncFate(userId, input, fate) {
      const { sessionId } = input;
      if (fate.kind === 'done') {
        const o = fate.outcome ?? {};
        const result: LessonResult = {
          lessonId: input.lessonId,
          correctCount: o.correctCount ?? 0,
          totalCount: o.totalCount ?? 0,
          starsEarned: o.starsEarned ?? 0,
          starsAdded: o.starsAdded ?? 0,
        };
        await stores.outbox.markSynced(userId, sessionId, result);
        syncedListeners.forEach((listener) => listener(sessionId, result));
        return;
      }
      if (fate.kind === 'retry' || fate.kind === 'unanswered') {
        await stores.outbox.markFailed(userId, sessionId, fate.kind === 'retry' ? fate.code : 'NO_RESULT');
        return;
      }
      if (fate.code === OFFLINE_SESSION_EXPIRED) {
        await stores.outbox.discard(userId, sessionId);
        expiredListeners.forEach((listener) => listener(sessionId));
        return;
      }
      await stores.outbox.markRejected(userId, sessionId, fate.code);
      rejectedListeners.forEach((listener) => listener(sessionId));
    },
    onSynced(listener) {
      syncedListeners.add(listener);
      return () => void syncedListeners.delete(listener);
    },
    isRejected: (userId, sessionId) => stores.outbox.isRejected(userId, sessionId).catch(() => false),
    onRejected(listener) {
      rejectedListeners.add(listener);
      return () => void rejectedListeners.delete(listener);
    },
    onExpired(listener) {
      expiredListeners.add(listener);
      return () => void expiredListeners.delete(listener);
    },
    pendingCount: async (userId) => (await stores.outbox.pending(userId)).length,
    result: (userId, sessionId) => stores.outbox.result(userId, sessionId).catch(() => null),
    async localProgress(userId, lessonIds) {
      const out: Record<string, { passed: number; total: number }> = {};
      for (const id of lessonIds) {
        const content = await cached(userId, id);
        if (!content) continue;
        const state = parseLessonSession(await stores.progress.load(userId, id).catch(() => null), content);
        if (!state) continue;
        const total = content.items.filter((i) => i.kind === 'question').length;
        out[id] = { passed: state.passed.length, total };
      }
      return out;
    },
  };
}
