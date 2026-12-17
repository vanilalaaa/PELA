import type { SnapshotStore } from '../../../core/application/snapshot';
import type { ChallengeRepository } from './ChallengeRepository';
import type { PracticeHub } from './types';

export interface ChallengeUseCases extends ChallengeRepository {
  /** Ảnh chụp Practice Hub để mở được khi mất mạng. */
  hubSnapshots: SnapshotStore<PracticeHub>;
}

export function createChallengeUseCases(repo: ChallengeRepository, hubSnapshots: SnapshotStore<PracticeHub>): ChallengeUseCases {
  return {
    getHub: () => repo.getHub(),
    getSession: (type) => repo.getSession(type),
    submit: (sessionId, answers) => repo.submit(sessionId, answers),
    hubSnapshots,
  };
}
