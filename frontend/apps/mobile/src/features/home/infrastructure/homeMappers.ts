import type { CefrLevel } from '../../../domain/types';
import type { HomeSummaryDto } from '../../../core/infrastructure/http/pendingContracts';
import type { HomeSummary } from '../application/types';

/**
 * `GET /home/summary` → `HomeSummary`. openapi chỉ có tiến độ Từ vựng (API-23 chưa có Nghe, Viết), nên tổng quan lấy theo
 * kỹ năng duy nhất đang có; kỹ năng thiếu thì không hiện (SRS 4.2.3).
 */
export const toHomeSummary = (dto: HomeSummaryDto): HomeSummary => ({
  cefrLevel: dto.cefrLevel as CefrLevel,
  starTotal: dto.starTotal,
  currentStreak: dto.currentStreak,
  skills: { overall: dto.vocabulary, vocabulary: dto.vocabulary },
  dueReviewCount: dto.dueReviewCount,
  continueLesson: dto.continueLesson
    ? {
        topicId: dto.continueLesson.topicId,
        topicName: dto.continueLesson.topicName,
        topicOrder: dto.continueLesson.topicOrder,
        lessonId: dto.continueLesson.lessonId,
        lessonOrder: dto.continueLesson.lessonOrder,
        lessonCount: dto.continueLesson.lessonCount,
      }
    : null,
  challenge: dto.challenge
    ? {
        type: dto.challenge.type,
        status: dto.challenge.status,
        questionCount: dto.challenge.questionCount,
        answeredCount: dto.challenge.answeredCount,
        starsEarned: dto.challenge.starsEarned ?? null,
        maxStars: dto.challenge.maxStars,
      }
    : null,
});
