import { describe, expect, it } from 'vitest';
import cases from '@pela/fixtures/challenge-compose-cases.json';
import { composeChallenge, type ChallengeMode } from './index';

describe('composeChallenge (challenge-compose-cases.json)', () => {
  for (const c of cases.cases) {
    it(c.name, () => {
      const result = composeChallenge({
        seed: c.input.seed,
        size: c.input.size,
        mode: c.input.mode as ChallengeMode,
        due: c.input.due.map((d) => ({ vocabId: d.vocab_id, weak: d.weak })),
        otherPool: c.input.other_pool,
        newVocab: c.input.new_vocab,
        learnedVocab: c.input.learned_vocab ?? [],
      });
      expect(result.map((t) => ({ vocab_id: t.vocabId, source: t.source }))).toEqual(c.expected);
    });
  }
});
