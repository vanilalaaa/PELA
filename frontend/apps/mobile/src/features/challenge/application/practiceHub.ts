import type { PracticeHub, TodayChallengeInfo } from './types';

/** Số sao đạt được chỉ hiện khi đã xong; trước đó chỉ nói mức tối đa (không tự tính, BR-23). */
export function hubChallengeSummary(info: TodayChallengeInfo) {
  return info.status === 'completed'
    ? ({ status: 'completed', starsEarned: info.starsEarned ?? 0, maxStars: info.maxStars } as const)
    : ({ status: info.status, questionCount: info.questionCount, maxStars: info.maxStars } as const);
}

/** Ngày mở Weekly kế tiếp do server trả; hôm nay đã là Weekly thì không hiện dòng này. */
export function upcomingWeeklyDate(info: TodayChallengeInfo): string | null {
  return info.type === 'daily' ? info.nextWeeklyDate : null;
}

/** Dạng lưu ảnh chụp; dữ liệu hỏng → null. */
export function parsePracticeHub(raw: unknown): PracticeHub | null {
  if (!raw || typeof raw !== 'object') return null;
  const h = raw as Partial<PracticeHub>;
  if (typeof h.dueReviewCount !== 'number' || !h.challenge || typeof h.challenge.status !== 'string') return null;
  return h as PracticeHub;
}
