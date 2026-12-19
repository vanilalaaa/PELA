import { describe, expect, it } from 'vitest';
import sm2Cases from '@pela/fixtures/sm2-cases.json';
import {
  SM2_DEFAULTS,
  applyReview,
  graduationEasinessFactor,
  isWeak,
  nextReviewDate,
  type Sm2Params,
  type Sm2State,
} from './sm2';

const p = sm2Cases.params;
const params: Sm2Params = {
  initialEasinessFactor: p.initial_easiness_factor,
  minEasinessFactor: p.min_easiness_factor,
  qualityCorrect: p.quality_correct,
  qualityWrong: p.quality_wrong,
  failuresBeforeReinforcement: p.failures_before_reinforcement,
  firstIntervalsDays: [p.first_intervals_days[0]!, p.first_intervals_days[1]!],
  weakGraduationEasinessFactor: p.weak_graduation_easiness_factor,
  weakErrorCount: p.weak_error_count,
};

interface FixtureState {
  easiness_factor: number;
  repetitions: number;
  interval_days: number;
  consecutive_failures: number;
  needs_reinforcement: boolean;
  error_count: number;
}

function toState(s: FixtureState): Sm2State {
  return {
    easinessFactor: s.easiness_factor,
    repetitions: s.repetitions,
    intervalDays: s.interval_days,
    consecutiveFailures: s.consecutive_failures,
    needsReinforcement: s.needs_reinforcement,
    errorCount: s.error_count,
  };
}

describe('SM-2 test vectors', () => {
  it('tham số fixture khớp SM2_DEFAULTS', () => {
    expect(params).toEqual(SM2_DEFAULTS);
  });

  for (const c of sm2Cases.cases) {
    it(`${c.id}: ${c.description}`, () => {
      let state = toState(c.initial);
      for (const review of c.reviews) state = applyReview(state, review, params);
      expect(state).toEqual(toState(c.expected));
    });
  }

  for (const c of sm2Cases.graduation_cases) {
    it(`graduation ${c.id}: ${c.description}`, () => {
      expect(graduationEasinessFactor(c.error_count, params)).toBe(c.expected_easiness_factor);
    });
  }

  for (const c of sm2Cases.weak_cases) {
    it(`weak ${c.id}: ${c.description}`, () => {
      let state = toState(c.initial);
      for (const review of c.reviews) state = applyReview(state, review, params);
      expect(isWeak(state, c.reviewed || c.reviews.length > 0, params)).toBe(c.expected_weak);
    });
  }

  for (const c of sm2Cases.next_review_date_cases) {
    it(`next review date ${c.id}`, () => {
      expect(nextReviewDate(c.local_date, c.interval_days)).toBe(c.expected);
    });
  }
});
