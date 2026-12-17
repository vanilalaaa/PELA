import type { ChallengeRepository } from './ChallengeRepository';

export type ChallengeUseCases = ChallengeRepository;

export function createChallengeUseCases(repo: ChallengeRepository): ChallengeUseCases {
  return {
    getHub: () => repo.getHub(),
    getSession: (type) => repo.getSession(type),
    submit: (sessionId, answers) => repo.submit(sessionId, answers),
  };
}
