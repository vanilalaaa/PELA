import { describe, expect, it } from 'vitest';
import { hubChallengeSummary, parsePracticeHub, upcomingWeeklyDate } from './practiceHub';
import type { TodayChallengeInfo } from './types';

const info: TodayChallengeInfo = {
  date: '2026-12-18',
  type: 'daily',
  sessionId: null,
  status: 'not_started',
  questionCount: 12,
  answeredCount: 0,
  starsEarned: null,
  maxStars: 5,
  nextWeeklyDate: '2026-12-20',
};

describe('practiceHub', () => {
  it('chưa xong: số câu và sao tối đa; đã xong: sao đạt được', () => {
    expect(hubChallengeSummary(info)).toEqual({ status: 'not_started', questionCount: 12, maxStars: 5 });
    expect(hubChallengeSummary({ ...info, status: 'completed', starsEarned: 4 })).toEqual({
      status: 'completed',
      starsEarned: 4,
      maxStars: 5,
    });
  });

  it('ngày Weekly lấy từ server, ẩn khi hôm nay là Weekly', () => {
    expect(upcomingWeeklyDate(info)).toBe('2026-12-20');
    expect(upcomingWeeklyDate({ ...info, type: 'weekly' })).toBeNull();
  });

  it('ảnh chụp hỏng → null', () => {
    expect(parsePracticeHub(null)).toBeNull();
    expect(parsePracticeHub({ dueReviewCount: 1 })).toBeNull();
    expect(parsePracticeHub({ dueReviewCount: 1, challenge: info })).not.toBeNull();
  });
});
