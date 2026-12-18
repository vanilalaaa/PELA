import type { SnapshotStore } from '../../../core/application/snapshot';
import type { ChallengeOutbox } from './ChallengeOutbox';
import type { ChallengeRepository } from './ChallengeRepository';
import { isResumable, localDay, toOpenError, type ChallengeOpenError, type ChallengeProgress } from './challengeSession';
import type { ChallengeAnswer, ChallengeResult, ChallengeSession, ChallengeType, PracticeHub } from './types';

export interface ChallengeStores {
  /** Ảnh chụp Practice Hub để mở được khi mất mạng. */
  hub: SnapshotStore<PracticeHub>;
  session: SnapshotStore<ChallengeSession>;
  progress: SnapshotStore<ChallengeProgress>;
  outbox: ChallengeOutbox;
}

export type SubmitOutcome = { kind: 'graded'; result: ChallengeResult } | { kind: 'queued' };

/** Mất mạng hoặc server lỗi (5xx): giữ lại để gửi sau. Lỗi khác là do yêu cầu, gửi lại cũng không được. */
const isTransient = (e: unknown) => {
  const status = (e as { status?: unknown } | null)?.status;
  return status === 0 || (typeof status === 'number' && status >= 500);
};

/** 422: còn câu chưa trả lời. Gửi lại cùng đáp án vẫn bị từ chối, nên là lỗi vĩnh viễn. */
export const CHALLENGE_INCOMPLETE = 'CHALLENGE_INCOMPLETE';
const isIncomplete = (e: unknown) => {
  const err = e as { status?: unknown; code?: unknown } | null;
  return err?.status === 422 && err.code === CHALLENGE_INCOMPLETE;
};

export class ChallengeOpenFailure extends Error {
  constructor(readonly kind: ChallengeOpenError) {
    super(`Challenge open failed: ${kind}`);
  }
}

export interface OpenedChallenge {
  session: ChallengeSession;
  answers: ChallengeAnswer[];
}

export interface ChallengeUseCases {
  getHub(): Promise<PracticeHub>;
  hubSnapshots: SnapshotStore<PracticeHub>;
  /** Tải phiên hôm nay; mất mạng thì dùng bản đã lưu trong ngày. Kèm các câu đã trả lời. */
  open(userId: string, type: ChallengeType, online: boolean): Promise<OpenedChallenge>;
  saveProgress(userId: string, sessionId: string, answers: ChallengeAnswer[]): Promise<void>;
  /** Ghi vào hàng chờ rồi gửi ngay nếu `online`; chấm và sao luôn do server (BR-23). */
  submit(userId: string, sessionId: string, answers: ChallengeAnswer[], online: boolean): Promise<SubmitOutcome>;
  /** Gửi lại mọi bài chờ; trả số bài đã đồng bộ. */
  syncPending(userId: string): Promise<number>;
  pendingCount(userId: string): Promise<number>;
  /** Báo khi một bài chờ được server chấm; trả hàm huỷ theo dõi. */
  onSynced(listener: (result: ChallengeResult) => void): () => void;
  /** Phiên không còn trên server (404 khi nộp): bỏ phiên và các câu đã trả lời đã lưu để mở lại phiên mới. */
  restart(): Promise<void>;
  /** Xoá bản lưu khi đăng xuất. */
  clear(): Promise<void>;
}

export function createChallengeUseCases(
  repo: ChallengeRepository,
  stores: ChallengeStores,
  now: () => Date = () => new Date(),
): ChallengeUseCases {
  const listeners = new Set<(result: ChallengeResult) => void>();
  const sending = new Map<string, Promise<ChallengeResult>>();

  const reject = async (userId: string, sessionId: string, code: string) => {
    const all = await stores.outbox.list(userId);
    await stores.outbox.replace(userId, all.map((s) => (s.sessionId === sessionId ? { ...s, rejectedCode: code } : s)));
  };

  const remove = async (userId: string, sessionId: string) => {
    const rest = (await stores.outbox.list(userId)).filter((s) => s.sessionId !== sessionId);
    await stores.outbox.replace(userId, rest);
  };

  /** Server đã chấm: bỏ khỏi hàng chờ và ghi bản lưu là đã xong để offline không làm lại. */
  const settle = async (userId: string, result: ChallengeResult) => {
    await remove(userId, result.sessionId);
    await stores.progress.clear().catch(() => undefined);
    const cached = await stores.session.load(userId).catch(() => null);
    if (cached?.sessionId === result.sessionId) {
      const { correctCount, starsEarned } = result;
      await stores.session.save(userId, { ...cached, status: 'completed', correctCount, starsEarned }).catch(() => undefined);
    }
    listeners.forEach((l) => l(result));
  };

  /** Một phiên chỉ có một lần gửi đang chạy (màn làm bài và đồng bộ nền có thể cùng gửi). */
  const send = (userId: string, sessionId: string, answers: ChallengeAnswer[]) => {
    const running = sending.get(sessionId);
    if (running) return running;
    const request = repo
      .submit(sessionId, answers)
      .then(async (result) => {
        await settle(userId, result);
        return result;
      })
      .finally(() => sending.delete(sessionId));
    sending.set(sessionId, request);
    return request;
  };

  return {
    getHub: () => repo.getHub(),
    hubSnapshots: stores.hub,
    async open(userId, type, online) {
      let session: ChallengeSession;
      try {
        session = await repo.getSession(type);
        await stores.session.save(userId, session).catch(() => undefined);
      } catch (e) {
        const kind = toOpenError(e, online);
        const cached = await stores.session.load(userId).catch(() => null);
        if ((kind !== 'offline' && kind !== 'network') || !isResumable(cached, type, localDay(now()))) {
          throw new ChallengeOpenFailure(kind);
        }
        session = cached;
      }
      const progress = await stores.progress.load(userId).catch(() => null);
      return { session, answers: progress?.sessionId === session.sessionId ? progress.answers : [] };
    },
    saveProgress: (userId, sessionId, answers) => stores.progress.save(userId, { sessionId, answers }),
    async submit(userId, sessionId, answers, online) {
      const others = (await stores.outbox.list(userId)).filter((s) => s.sessionId !== sessionId);
      await stores.outbox.replace(userId, [...others, { sessionId, answers }]);
      if (!online) return { kind: 'queued' };
      try {
        return { kind: 'graded', result: await send(userId, sessionId, answers) };
      } catch (e) {
        if (isTransient(e)) return { kind: 'queued' };
        if (isIncomplete(e)) await reject(userId, sessionId, CHALLENGE_INCOMPLETE);
        else await remove(userId, sessionId);
        throw e;
      }
    },
    async syncPending(userId) {
      let synced = 0;
      for (const item of (await stores.outbox.list(userId)).filter((s) => !s.rejectedCode)) {
        try {
          await send(userId, item.sessionId, item.answers);
          synced += 1;
        } catch (e) {
          // Phiên không còn hợp lệ trên server thì bỏ, lỗi khác giữ lại cho lần sau.
          const status = (e as { status?: number } | null)?.status;
          if (isIncomplete(e)) await reject(userId, item.sessionId, CHALLENGE_INCOMPLETE);
          else if (status === 404 || status === 422) await remove(userId, item.sessionId);
        }
      }
      return synced;
    },
    pendingCount: async (userId) => (await stores.outbox.list(userId)).filter((s) => !s.rejectedCode).length,
    onSynced(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async restart() {
      await Promise.all([stores.session.clear(), stores.progress.clear()]);
    },
    async clear() {
      await Promise.all([stores.hub.clear(), stores.session.clear()]);
    },
  };
}
