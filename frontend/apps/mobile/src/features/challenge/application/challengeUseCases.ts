import type { SnapshotStore } from '../../../core/application/snapshot';
import type { ChallengeRepository } from './ChallengeRepository';
import { isResumable, localDay, toOpenError, type ChallengeOpenError, type ChallengeProgress } from './challengeSession';
import type { ChallengeAnswer, ChallengeResult, ChallengeSession, ChallengeType, PracticeHub } from './types';

export interface ChallengeStores {
  /** Ảnh chụp Practice Hub để mở được khi mất mạng. */
  hub: SnapshotStore<PracticeHub>;
  session: SnapshotStore<ChallengeSession>;
  progress: SnapshotStore<ChallengeProgress>;
}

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
  submit(sessionId: string, answers: ChallengeAnswer[]): Promise<ChallengeResult>;
  /** Xoá bản lưu khi đăng xuất. */
  clear(): Promise<void>;
}

export function createChallengeUseCases(
  repo: ChallengeRepository,
  stores: ChallengeStores,
  now: () => Date = () => new Date(),
): ChallengeUseCases {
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
    submit: (sessionId, answers) => repo.submit(sessionId, answers),
    async clear() {
      await Promise.all([stores.hub.clear(), stores.session.clear()]);
    },
  };
}
