import type { CefrLevel } from '../../../domain/types';
import type { HomeSummaryDto } from '../../../core/infrastructure/http/contractTypes';
import type { HomeSummary } from '../application/types';

/**
 * `GET /home/summary` → `HomeSummary`: Từ vựng, Nghe, Viết (API-23); kỹ năng null thì không hiện (SRS 4.2.3). Tổng quan lấy
 * đúng `overall` server trả (API-79); thiếu hoặc null thì null.
 */
export const toHomeSummary = (dto: HomeSummaryDto): HomeSummary => ({
  cefrLevel: dto.cefrLevel as CefrLevel,
  starTotal: dto.starTotal,
  currentStreak: dto.currentStreak,
  overall: dto.overall ?? null,
  skills: {
    // null = cấp chưa có từ / bài nghe / đề Writing: ẩn kỹ năng đó.
    ...(dto.vocabulary ? { vocabulary: dto.vocabulary } : {}),
    ...(dto.listening ? { listening: dto.listening } : {}),
    ...(dto.writing ? { writing: dto.writing } : {}),
  },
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
        date: dto.challenge.date,
        sessionId: dto.challenge.sessionId ?? null,
        status: dto.challenge.status,
        questionCount: dto.challenge.questionCount,
        answeredCount: dto.challenge.answeredCount,
        starsEarned: dto.challenge.starsEarned ?? null,
        maxStars: dto.challenge.maxStars,
      }
    : null,
});
