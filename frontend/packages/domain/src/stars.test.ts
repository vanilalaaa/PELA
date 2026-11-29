import { describe, expect, it } from 'vitest';
import starsCases from '@pela/fixtures/stars-cases.json';
import { starsForSession, starsToAward, type SessionKind, type StarBands } from './stars';

const bands = starsCases.bands as unknown as StarBands;

describe('starsForSession test vectors (BR-16, BR-17)', () => {
  for (const c of starsCases.cases) {
    it(c.id, () => {
      expect(starsForSession({ kind: c.kind as SessionKind, correctCount: c.correct, totalCount: c.total }, bands)).toBe(c.expected);
    });
  }
});

describe('starsToAward test vectors (BR-36)', () => {
  for (const c of starsCases.awardCases) {
    it(c.id, () => expect(starsToAward(c.best, c.current)).toBe(c.expected));
  }
});
