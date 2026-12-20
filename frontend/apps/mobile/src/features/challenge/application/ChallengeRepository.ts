import type { ChallengeAnswer, ChallengeResult, ChallengeSession, ChallengeType, PracticeHub } from './types';

export interface ChallengeRepository {
  getHub(): Promise<PracticeHub>;
  /** Lấy hoặc sinh phiên hôm nay (BR-5). Lỗi 409: WEEKLY_TODAY, WEEKLY_NOT_TODAY, NO_CHALLENGE_CONTENT. */
  getSession(type: ChallengeType): Promise<ChallengeSession>;
  submit(sessionId: string, answers: ChallengeAnswer[]): Promise<ChallengeResult>;
}
