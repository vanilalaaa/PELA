import type { OutboxFate } from '../../../core/application/outboxFate';
import { readErrorWait } from '../../../core/application/errorWait';
import type { SnapshotStore } from '../../../core/application/snapshot';
import type { ChallengeOutbox } from './ChallengeOutbox';
import type { ChallengeRepository } from './ChallengeRepository';
import { buildOfflineChallenge, type OfflineChallengeSource } from './offlineChallenge';
import { isResumable, localDay, wordsToReview, toOpenError, type ChallengeOpenError, type ChallengeProgress, type ChallengeSubmission } from './challengeSession';
import type { ChallengeAnswer, ChallengeResult, ChallengeSession, ChallengeType, PracticeHub, ReviewWord } from './types';

export interface ChallengeStores {
  /** Ảnh chụp Practice Hub để mở được khi mất mạng. */
  hub: SnapshotStore<PracticeHub>;
  session: SnapshotStore<ChallengeSession>;
  progress: SnapshotStore<ChallengeProgress>;
  outbox: ChallengeOutbox;
  /** Dữ liệu đã kéo về để sinh Daily khi mất mạng (UC-21 A1); vắng = không sinh offline. */
  offline?: OfflineChallengeSource;
}

/** Lý do server từ chối bài chờ khi đồng bộ nền: còn câu chưa trả lời, hoặc phiên không còn trên server. */
export type RejectReason = 'incomplete' | 'gone';

/**
 * Câu khi phiên không nộp được vì không còn trên server (404, hoặc đồng bộ nền bị bỏ): 404 CHALLENGE_NOT_FOUND có câu riêng
 * "không tìm thấy"; mã khác (OFFLINE_SESSION_EXPIRED, OFFLINE_SESSION_INVALID, mã lạ) giữ câu "hết hạn".
 */
export type GoneMessage = 'notFound' | 'expired';
export const goneMessage = (code: unknown): GoneMessage => (code === 'CHALLENGE_NOT_FOUND' ? 'notFound' : 'expired');

export type SubmitOutcome = { kind: 'graded'; result: ChallengeResult } | { kind: 'queued' };

/** 422 `CHALLENGE_INCOMPLETE`: còn câu chưa trả lời. Mọi 422 đều là lỗi vĩnh viễn (gửi lại cùng đáp án vẫn bị từ chối). */
export const CHALLENGE_INCOMPLETE = 'CHALLENGE_INCOMPLETE';

/** Mã từ chối của push nghĩa là bài thiếu câu (như 422 khi nộp thẳng): giữ bản ghi kèm mã, không gửi lại. */
const PERMANENT_INCOMPLETE = new Set([CHALLENGE_INCOMPLETE, 'VALIDATION_FAILED']);
/** 409: cùng ngày đã có phiên khác hoàn thành (K10); `details` = {starsEarned, correctCount, totalCount}. */
export const ALREADY_COMPLETED = 'ALREADY_COMPLETED';

/** Số giây giữ lại khi 429 mà server không gửi `Retry-After`. */
const DEFAULT_RETRY_AFTER_SEC = 60;

/**
 * Lỗi khi nộp bài chờ. Chỉ lỗi chắc chắn vĩnh viễn mới được bỏ khỏi hàng chờ:
 * - `incomplete` (mọi 422, vd. CHALLENGE_INCOMPLETE, VALIDATION_FAILED): giữ bản ghi kèm mã lỗi, không gửi lại;
 * - `completed` (409 ALREADY_COMPLETED): ngày này đã có kết quả: bỏ khỏi hàng chờ và dùng kết quả đã có;
 * - `gone` (404): phiên không còn trên server, gửi lại vô ích: bỏ;
 * - còn lại (401 sau khi đã làm mới token, 429, mạng, 5xx, mã lạ): giữ để gửi lại; 429 tôn trọng `Retry-After`.
 */
type Fate = { kind: 'incomplete'; code: string } | { kind: 'completed'; stars: number; correct: number; total: number } | { kind: 'gone' } | { kind: 'keep'; holdSec: number | null };
export function classifySubmitError(e: unknown): Fate {
  const err = (e ?? {}) as { status?: unknown; code?: unknown; details?: unknown; retryAfterSec?: unknown };
  if (err.status === 422) return { kind: 'incomplete', code: typeof err.code === 'string' && err.code ? err.code : CHALLENGE_INCOMPLETE };
  if (err.status === 404) return { kind: 'gone' };
  if (err.status === 409 && err.code === ALREADY_COMPLETED) {
    const d = (err.details ?? {}) as { starsEarned?: unknown; correctCount?: unknown; totalCount?: unknown };
    if (typeof d.starsEarned === 'number' && typeof d.correctCount === 'number' && typeof d.totalCount === 'number') {
      return { kind: 'completed', stars: d.starsEarned, correct: d.correctCount, total: d.totalCount };
    }
  }
  if (err.status === 429) {
    return { kind: 'keep', holdSec: readErrorWait(e).retryAfterSec ?? DEFAULT_RETRY_AFTER_SEC };
  }
  return { kind: 'keep', holdSec: null };
}

/** Phiên sinh offline của ngày trước, nộp khi đã sang ngày mới. */
export const CHALLENGE_DAY_PASSED = 'CHALLENGE_DAY_PASSED';
export class ChallengeDayPassedError extends Error {
  readonly code = CHALLENGE_DAY_PASSED;
  constructor() {
    super(CHALLENGE_DAY_PASSED);
    this.name = 'ChallengeDayPassedError';
  }
}

export class ChallengeOpenFailure extends Error {
  constructor(readonly kind: ChallengeOpenError) {
    super(`Challenge open failed: ${kind}`);
  }
}

export interface OpenedChallenge {
  session: ChallengeSession;
  answers: ChallengeAnswer[];
  /** Từ cần ôn lại đã lưu khi phiên xong (mở lại sau khi tiến độ đã xoá); rỗng nếu không có. */
  review: ReviewWord[];
}

export interface ChallengeUseCases {
  getHub(): Promise<PracticeHub>;
  hubSnapshots: SnapshotStore<PracticeHub>;
  /** Tải phiên hôm nay; mất mạng thì dùng bản đã lưu trong ngày. Kèm các câu đã trả lời. */
  open(userId: string, type: ChallengeType, online: boolean): Promise<OpenedChallenge>;
  saveProgress(userId: string, sessionId: string, answers: ChallengeAnswer[]): Promise<void>;
  /** Ghi vào hàng chờ rồi gửi ngay nếu `online`; chấm và sao luôn do server (BR-23). */
  submit(userId: string, sessionId: string, answers: ChallengeAnswer[], online: boolean): Promise<SubmitOutcome>;
  /**
   * Ghi số phận của một bài trong outbox sau `POST /sync/push` (UC-14): xong thì ghi kết quả chuẩn, bỏ khỏi hàng chờ và báo
   * `onSynced`; bị từ chối vì thiếu câu (CHALLENGE_INCOMPLETE, VALIDATION_FAILED) thì ngừng gửi và báo `incomplete`; từ chối
   * khác (phiên không còn, quá hạn, sai luật) thì bỏ và báo `gone`; lỗi tạm thì giữ lại.
   */
  applySyncFate(userId: string, submission: ChallengeSubmission, fate: OutboxFate): Promise<void>;
  pendingCount(userId: string): Promise<number>;
  /** Báo khi một bài chờ được server chấm; trả hàm huỷ theo dõi. */
  onSynced(listener: (result: ChallengeResult) => void): () => void;
  /**
   * Báo khi đồng bộ nền bị server từ chối vĩnh viễn (404, mọi 422); trả hàm huỷ theo dõi.
   * `code`: mã lỗi server khi có (vd. CHALLENGE_NOT_FOUND).
   */
  onRejected(listener: (sessionId: string, reason: RejectReason, code?: string) => void): () => void;
  /** Báo khi một bài chờ có kết quả cuối, dù được chấm hay bị từ chối: nơi chỉ cần bỏ nhãn "Chờ đồng bộ" nghe cái này. */
  onSettled(listener: () => void): () => void;
  /** Phiên không còn trên server (404 khi nộp): bỏ phiên và các câu đã trả lời đã lưu để mở lại phiên mới. */
  restart(): Promise<void>;
  /**
   * Phiên hôm nay đang làm dở trên máy (đã trả lời một phần, chưa nộp), đọc từ bản lưu, không gọi API: server chỉ biết tiến
   * độ khi phiên được nộp, nên Home dùng số này để hiện "Còn N câu" (GAP-152). Phiên ngày khác, đã xong hoặc chưa trả lời câu
   * nào thì null.
   */
  localProgress(userId: string): Promise<LocalChallengeProgress | null>;
  /** Xoá bản lưu khi đăng xuất. */
  clear(): Promise<void>;
}

export interface LocalChallengeProgress {
  sessionId: string;
  type: ChallengeType;
  /** Ngày của phiên (YYYY-MM-DD, giờ máy). */
  date: string;
  answered: number;
  total: number;
  /** Đã trả lời hết, bài đang nằm trong hàng chờ gửi (chưa có kết quả, sao do server tính sau khi đồng bộ). */
  queued: boolean;
}

export function createChallengeUseCases(
  repo: ChallengeRepository,
  stores: ChallengeStores,
  now: () => Date = () => new Date(),
): ChallengeUseCases {
  const listeners = new Set<(result: ChallengeResult) => void>();
  const rejectedListeners = new Set<(sessionId: string, reason: RejectReason, code?: string) => void>();
  const sending = new Map<string, Promise<ChallengeResult>>();
  /** 429: không gửi lại trước mốc này (theo `Retry-After`). */
  let holdUntil = 0;
  const held = () => now().getTime() < holdUntil;
  const handleFailure = (e: unknown) => {
    const fate = classifySubmitError(e);
    if (fate.kind === 'keep' && fate.holdSec !== null) holdUntil = Math.max(holdUntil, now().getTime() + fate.holdSec * 1000);
    return fate;
  };

  const reject = (userId: string, sessionId: string, code: string) => stores.outbox.markRejected(userId, sessionId, code);
  const remove = (userId: string, sessionId: string) => stores.outbox.remove(userId, sessionId);

  /** Server đã chấm: bỏ khỏi hàng chờ và ghi bản lưu là đã xong để offline không làm lại. */
  const settle = async (userId: string, result: ChallengeResult, answers: ChallengeAnswer[]) => {
    await remove(userId, result.sessionId);
    // Chỉ xoá tiến độ của đúng phiên vừa đồng bộ; phiên hôm nay đang làm dở phải giữ nguyên.
    const progress = await stores.progress.load(userId).catch(() => null);
    if (progress?.sessionId === result.sessionId) await stores.progress.clear().catch(() => undefined);
    const cached = await stores.session.load(userId).catch(() => null);
    if (cached?.sessionId === result.sessionId) {
      const { correctCount, starsEarned } = result;
      // Danh sách của server (API-60) trước; không có (409 đã nộp, phiên cũ) thì tính tạm từ đáp án đã trả lời.
      const reviewWords = result.reviewWords ?? wordsToReview(cached, answers);
      await stores.session.save(userId, { ...cached, status: 'completed', correctCount, starsEarned, reviewWords }).catch(() => undefined);
    }
    listeners.forEach((l) => l(result));
  };

  /** Một phiên chỉ có một lần gửi đang chạy (màn làm bài và đồng bộ nền có thể cùng gửi). */
  const send = (userId: string, sessionId: string, answers: ChallengeAnswer[]) => {
    const running = sending.get(sessionId);
    if (running) return running;
    const request = repo
      .submit(sessionId, answers)
      .catch(async (e): Promise<ChallengeResult> => {
        // 409 ALREADY_COMPLETED: không còn gì để gửi; dùng kết quả đã có của ngày đó.
        const fate = classifySubmitError(e);
        if (fate.kind !== 'completed') throw e;
        const cached = await stores.session.load(userId).catch(() => null);
        const known = cached?.sessionId === sessionId ? cached : null;
        return {
          sessionId,
          type: known?.type ?? 'daily',
          correctCount: fate.correct,
          totalCount: fate.total,
          starsEarned: fate.stars,
          maxStars: Math.max(known?.maxStars ?? 5, fate.stars),
          currentStreak: null,
          reviewCardsUpdated: 0,
          alreadyCompleted: true,
          reviewWords: null,
        };
      })
      .then(async (result) => {
        await settle(userId, result, answers);
        return result;
      })
      .finally(() => sending.delete(sessionId));
    sending.set(sessionId, request);
    return request;
  };

  return {
    async localProgress(userId) {
      const [session, progress] = await Promise.all([
        stores.session.load(userId).catch(() => null),
        stores.progress.load(userId).catch(() => null),
      ]);
      if (!session || session.status === 'completed' || session.challengeDate !== localDay(now())) return null;
      if (!progress || progress.sessionId !== session.sessionId) return null;
      const items = new Set(session.items.map((i) => i.itemId));
      const answered = new Set(progress.answers.filter((a) => items.has(a.itemId)).map((a) => a.itemId)).size;
      const total = session.items.length;
      const base = { sessionId: session.sessionId, type: session.type, date: session.challengeDate, total };
      if (answered === 0) return null;
      if (answered < total) return { ...base, answered, queued: false };
      // Làm xong mà chưa có kết quả: chỉ báo "chờ đồng bộ" khi bài thật sự đang chờ gửi (bài bị từ chối không nằm trong `pending`).
      const pending = await stores.outbox.pending(userId).catch(() => []);
      return pending.some((p) => p.sessionId === session.sessionId) ? { ...base, answered: total, queued: true } : null;
    },
    getHub: () => repo.getHub(),
    hubSnapshots: stores.hub,
    async open(userId, type, online) {
      let session: ChallengeSession;
      const previous = await stores.session.load(userId).catch(() => null);
      const today = localDay(now());
      // Phiên sinh offline của hôm nay: làm tiếp và nộp qua sync push; server dùng cùng sessionId và itemId nên không lấy
      // phiên của server đè lên các câu đã trả lời.
      // Weekly sinh offline mà thiếu từ thì đã phát Daily thay (K9): mở lại đúng phiên đó.
      const offlineToday = previous?.offline && (isResumable(previous, type, today) || (type === 'weekly' && isResumable(previous, 'daily', today)));
      if (previous && offlineToday) {
        const progress = await stores.progress.load(userId).catch(() => null);
        return { session: previous, answers: progress?.sessionId === previous.sessionId ? progress.answers : [], review: previous.reviewWords ?? [] };
      }
      try {
        session = await repo.getSession(type);
        // Server trả danh sách khi phiên đã xong (API-60); chưa có thì giữ bản đã lưu của chính phiên này (tính tạm trên máy).
        const reviewWords = session.reviewWords ?? (previous?.sessionId === session.sessionId ? previous.reviewWords : undefined);
        if (reviewWords) session = { ...session, reviewWords };
        await stores.session.save(userId, session).catch(() => undefined);
      } catch (e) {
        const kind = toOpenError(e, online);
        if (kind !== 'offline' && kind !== 'network') throw new ChallengeOpenFailure(kind);
        if (isResumable(previous, type, today)) {
          session = previous;
        } else {
          const data = stores.offline ? await stores.offline.load(userId).catch(() => null) : null;
          const built = data ? buildOfflineChallenge(userId, today, type, data) : null;
          if (built?.kind !== 'built') throw new ChallengeOpenFailure(kind);
          session = built.session;
          await stores.session.save(userId, session);
        }
      }
      const progress = await stores.progress.load(userId).catch(() => null);
      return { session, answers: progress?.sessionId === session.sessionId ? progress.answers : [], review: session.reviewWords ?? [] };
    },
    saveProgress: (userId, sessionId, answers) => stores.progress.save(userId, { sessionId, answers }),
    async submit(userId, sessionId, answers, online) {
      const cached = await stores.session.load(userId).catch(() => null);
      const offlineSession = cached?.sessionId === sessionId ? cached.offline : undefined;
      if (offlineSession) {
        // Server chỉ nhận phiên offline nộp trong đúng ngày của phiên (OFFLINE_SESSION_INVALID): sang ngày mới thì báo ngay,
        // không đưa vào outbox một bài chắc chắn bị từ chối.
        if (offlineSession.challengeDate !== localDay(now())) throw new ChallengeDayPassedError();
        // Server chưa có phiên này: chỉ nộp qua `POST /sync/push` kèm phiên (UC-21 A1), không gọi nộp thẳng.
        await stores.outbox.enqueue(userId, { sessionId, answers, offlineSession });
        return { kind: 'queued' };
      }
      await stores.outbox.enqueue(userId, { sessionId, answers });
      if (!online || held()) return { kind: 'queued' };
      try {
        return { kind: 'graded', result: await send(userId, sessionId, answers) };
      } catch (e) {
        const fate = handleFailure(e);
        if (fate.kind === 'keep') return { kind: 'queued' };
        if (fate.kind === 'incomplete') await reject(userId, sessionId, fate.code);
        else await remove(userId, sessionId);
        throw e;
      }
    },
    async applySyncFate(userId, { sessionId, answers }, fate) {
      if (fate.kind === 'retry' || fate.kind === 'unanswered') return;
      if (fate.kind === 'drop') {
        const reason: RejectReason = PERMANENT_INCOMPLETE.has(fate.code) ? 'incomplete' : 'gone';
        if (reason === 'incomplete') await reject(userId, sessionId, fate.code);
        else await remove(userId, sessionId);
        if (reason === 'gone') {
          // Phiên sinh offline bị từ chối (vd. OFFLINE_SESSION_INVALID): bỏ bản lưu để mở lại lấy phiên của server.
          const cached = await stores.session.load(userId).catch(() => null);
          if (cached?.sessionId === sessionId && cached.offline) await Promise.all([stores.session.clear(), stores.progress.clear()]);
        }
        rejectedListeners.forEach((l) => l(sessionId, reason, fate.code));
        return;
      }
      const o = fate.outcome ?? {};
      const cached = await stores.session.load(userId).catch(() => null);
      const known = cached?.sessionId === sessionId ? cached : null;
      const starsEarned = o.starsEarned ?? 0;
      await settle(
        userId,
        {
          sessionId,
          type: known?.type ?? 'daily',
          correctCount: o.correctCount ?? 0,
          totalCount: o.totalCount ?? known?.items.length ?? 0,
          starsEarned,
          maxStars: Math.max(known?.maxStars ?? 5, starsEarned),
          currentStreak: null,
          reviewCardsUpdated: 0,
          alreadyCompleted: fate.status === 'duplicate',
          reviewWords: null,
        },
        answers,
      );
    },
    pendingCount: async (userId) => (await stores.outbox.pending(userId)).length,
    onSynced(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    onRejected(listener) {
      rejectedListeners.add(listener);
      return () => void rejectedListeners.delete(listener);
    },
    onSettled(listener) {
      const onSynced = () => listener();
      const onRejected = () => listener();
      listeners.add(onSynced);
      rejectedListeners.add(onRejected);
      return () => {
        listeners.delete(onSynced);
        rejectedListeners.delete(onRejected);
      };
    },
    async restart() {
      await Promise.all([stores.session.clear(), stores.progress.clear()]);
    },
    async clear() {
      await Promise.all([stores.hub.clear(), stores.session.clear()]);
    },
  };
}
