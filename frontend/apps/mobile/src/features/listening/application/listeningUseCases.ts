import type { AudioPrefetchPort } from '../../../core/application/audio';
import type { OutboxFate } from '../../../core/application/outboxFate';
import { isAudioReady, toListeningError, type ListeningError } from './listeningErrors';
import { provisionalScore, startSession, type ListeningSessionState } from './listeningSession';
import type { IdGeneratorPort } from '../../../core/application/idGenerator';
import type { ListeningRepository } from './ListeningRepository';
import type { ListeningContentCache, ListeningOutbox } from './ListeningStores';
import type { CefrLevel, ListeningClip, ListeningClipSummary, ListeningResult, ListeningSubmitInput, ListeningTopic } from './types';

/** Dữ liệu và nguồn của nó: `stale` = lấy từ bản lưu trên máy vì lần tải gần nhất lỗi mạng hoặc server. */
export interface Loaded<T> {
  data: T;
  stale: boolean;
}

/** Nộp xong: server đã chấm (có sao); hoặc đang chờ gửi (outbox) kèm số câu đúng tính tạm tại máy nếu có. */
export type SubmitOutcome =
  | { kind: 'graded'; result: ListeningResult }
  | { kind: 'queued'; provisional: { correct: number; total: number } | null; error: ListeningError | null };

export type SyncedListener = (sessionId: string, result: ListeningResult) => void;

export interface ListeningUseCases {
  listTopics(userId: string, level: CefrLevel): Promise<Loaded<ListeningTopic[]>>;
  listClips(userId: string, topic: string, level: CefrLevel): Promise<Loaded<ListeningClipSummary[]>>;
  /**
   * Mở bài để làm: tải mới và lưu trên máy (kèm tải sẵn audio); lỗi mạng thì dùng bản đã lưu. `audioNotReady` (404 hoặc audio
   * chưa sẵn sàng, API-52) được ném ra. Bài chưa từng tải và đang offline thì ném lỗi mạng.
   */
  openClip(userId: string, clipId: string): Promise<Loaded<ListeningClip>>;
  /** Bắt đầu một phiên làm bài: `sessionId` do client sinh (gửi lại an toàn, BR-23) và thời điểm bắt đầu. */
  start(clip: ListeningClip): ListeningSessionState;
  /** Tải sẵn nội dung và audio của các bài trong nền để nghe offline (lỗi bỏ qua). */
  prefetchClips(userId: string, clipIds: readonly string[]): Promise<void>;
  /** Ghi vào outbox rồi gửi ngay nếu `online`; lỗi thì bài ở lại hàng đợi. Chấm và sao luôn do server (BR-23). */
  submit(userId: string, clip: ListeningClip, input: ListeningSubmitInput, online: boolean): Promise<SubmitOutcome>;
  /**
   * Ghi số phận của một bài trong outbox sau `POST /sync/push` (UC-14). Xong thì lấy kết quả đầy đủ (từng câu, lời thoại) bằng
   * cách gửi lại cùng `sessionId` (idempotent, không cộng thêm sao, BR-23) rồi báo `onSynced`; lấy không được thì giữ lại để lần
   * sau thử tiếp. Lỗi tạm thì giữ; bị từ chối vĩnh viễn thì bỏ khỏi hàng đợi.
   */
  applySyncFate(userId: string, input: ListeningSubmitInput, fate: OutboxFate): Promise<void>;
  /** Số bài nghe còn trong outbox chưa đồng bộ (BR-13). */
  pendingCount(userId: string): Promise<number>;
  /** Kết quả server đã chấm cho phiên (sau khi đồng bộ); null khi chưa có. */
  result(userId: string, sessionId: string): Promise<ListeningResult | null>;
  /** Báo khi một bài chờ được đồng bộ xong; trả hàm hủy theo dõi. */
  onSynced(listener: SyncedListener): () => void;
}

/** Lỗi đáng dùng bản lưu thay thế: mất mạng hoặc server lỗi (5xx), không phải lỗi của yêu cầu. */
const isTransient = (e: unknown): boolean => {
  const status = (e as { status?: unknown } | null)?.status;
  return status === 0 || (typeof status === 'number' && status >= 500);
};

const isArray = (v: unknown): v is unknown[] => Array.isArray(v);

/** Khuôn bài đã lưu; khuôn cũ hoặc hỏng → null. */
export function parseListeningClip(raw: unknown, clipId: string): ListeningClip | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<ListeningClip>;
  if (c.clipId !== clipId || typeof c.audioUrl !== 'string' || !isArray(c.questions)) return null;
  // Bản lưu trước khi có lời thoại (API-57) không có `transcript`: coi như rỗng.
  return { ...(c as ListeningClip), transcript: isArray(c.transcript) ? c.transcript : [] };
}

export class ListeningOpenError extends Error {
  constructor(readonly error: ListeningError) {
    super(`Listening open failed: ${error.kind}`);
  }
}

export function createListeningUseCases(
  repo: ListeningRepository,
  stores: { content: ListeningContentCache; outbox: ListeningOutbox },
  audio: AudioPrefetchPort = { prefetch: async () => undefined },
  ids: IdGeneratorPort = {
    newId: () => {
      throw new Error('IdGeneratorPort chưa được cấp cho ListeningUseCases');
    },
  },
  now: () => Date = () => new Date(),
): ListeningUseCases {
  const listeners = new Set<SyncedListener>();
  const emit = (sessionId: string, result: ListeningResult) => listeners.forEach((l) => l(sessionId, result));

  /** Tải mới; lỗi tạm thời thì dùng bản lưu (đúng khuôn), không có bản lưu thì ném lại lỗi gốc. */
  async function withFallback<T>(fetch: () => Promise<T>, save: (v: T) => Promise<void>, load: () => Promise<unknown>, valid: (raw: unknown) => T | null): Promise<Loaded<T>> {
    try {
      const data = await fetch();
      await save(data).catch(() => undefined);
      return { data, stale: false };
    } catch (e) {
      if (!isTransient(e)) throw e;
      const cached = valid(await load().catch(() => null));
      if (cached === null) throw e;
      return { data: cached, stale: true };
    }
  }

  async function fetchClip(userId: string, clipId: string): Promise<ListeningClip> {
    const clip = await repo.getClip(clipId);
    if (!isAudioReady(clip.audioUrl)) throw new ListeningOpenError({ kind: 'audioNotReady' });
    await stores.content.saveClip(userId, clip).catch(() => undefined);
    await audio.prefetch([clip.audioUrl]).catch(() => undefined);
    return clip;
  }

  return {
    listTopics: (userId, level) =>
      withFallback(
        () => repo.listTopics(level),
        (v) => stores.content.saveTopics(userId, level, v),
        () => stores.content.loadTopics(userId, level),
        (raw) => (isArray(raw) ? (raw as ListeningTopic[]) : null),
      ),
    listClips: (userId, topic, level) =>
      withFallback(
        () => repo.listClips(topic, level),
        (v) => stores.content.saveClips(userId, topic, level, v),
        () => stores.content.loadClips(userId, topic, level),
        (raw) => (isArray(raw) ? (raw as ListeningClipSummary[]) : null),
      ),
    async openClip(userId, clipId) {
      try {
        return { data: await fetchClip(userId, clipId), stale: false };
      } catch (e) {
        if (e instanceof ListeningOpenError) throw e;
        const error = toListeningError(e);
        if (!isTransient(e)) throw new ListeningOpenError(error);
        const cached = parseListeningClip(await stores.content.loadClip(userId, clipId).catch(() => null), clipId);
        if (!cached) throw new ListeningOpenError(error.kind === 'network' ? error : { kind: 'unknown' });
        return { data: cached, stale: true };
      }
    },
    async prefetchClips(userId, clipIds) {
      for (const id of clipIds) await fetchClip(userId, id).catch(() => undefined);
    },
    async submit(userId, clip, input, online) {
      await stores.outbox.enqueue(userId, input);
      const queued = (error: ListeningError | null): SubmitOutcome => ({ kind: 'queued', provisional: provisionalScore(clip, input.answers), error });
      if (!online) return queued({ kind: 'network' });
      try {
        const result = await repo.submit(input);
        await stores.outbox.markSynced(userId, input.sessionId, result).catch(() => undefined);
        return { kind: 'graded', result };
      } catch (e) {
        await stores.outbox.markFailed(userId, input.sessionId, String((e as { code?: string })?.code ?? 'ERROR')).catch(() => undefined);
        return queued(toListeningError(e));
      }
    },
    start: (clip) => startSession(ids.newId(), clip, now().toISOString()),
    async applySyncFate(userId, input, fate) {
      const failed = (code: string) => stores.outbox.markFailed(userId, input.sessionId, code).catch(() => undefined);
      if (fate.kind === 'unanswered') return failed('NO_RESULT');
      if (fate.kind === 'retry') return failed(fate.code);
      if (fate.kind === 'drop') return stores.outbox.discard(userId, input.sessionId);
      try {
        const result = await repo.submit(input);
        await stores.outbox.markSynced(userId, input.sessionId, result);
        emit(input.sessionId, result);
      } catch (e) {
        await failed(String((e as { code?: string })?.code ?? 'ERROR'));
      }
    },
    pendingCount: async (userId) => (await stores.outbox.pending(userId)).length,
    result: (userId, sessionId) => stores.outbox.result(userId, sessionId).catch(() => null),
    onSynced(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
