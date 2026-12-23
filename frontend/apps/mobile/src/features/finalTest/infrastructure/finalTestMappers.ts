import type { FinalTestAttemptsDto, FinalTestPaperDto, RoadmapTopicDto } from '../../../core/infrastructure/http/contractTypes';
import type { Schemas } from '@pela/api-contract';
import type { FinalTestPaper, FinalTestResult, FinalTestStatus, RecommendedLesson } from '../application/types';

/**
 * `final_test.pass_percent` mặc định (BR-20). Chỉ dùng khi nộp bài xong mà đọc lại trạng thái lỗi (kết quả nộp bài không
 * kèm ngưỡng); đạt hay không vẫn theo `passed` của server.
 */
export const DEFAULT_PASS_PERCENT = 80;

type ResultDto = Schemas['FinalTestResult'];

const toRecommended = (list: ResultDto['recommendedLessons']): RecommendedLesson[] =>
  list.map((l) => ({ lessonId: l.lessonId, order: l.orderIndex, missedCount: l.missedCount }));

/**
 * Trạng thái Final Test của một Topic, ghép từ `GET /roadmap/{topicId}` (tên, thứ tự, lượt, sao) và
 * `GET …/attempts` (`passPercent`, API-50); bài nên ôn lấy từ kết quả lượt trượt gần nhất.
 */
export function toFinalTestStatus(
  topic: RoadmapTopicDto,
  attempts: FinalTestAttemptsDto,
  recommendedLessons: RecommendedLesson[],
): FinalTestStatus {
  const ft = topic.finalTest;
  return {
    topicId: topic.topicId,
    topicName: topic.name,
    topicOrder: topic.orderIndex,
    questionCount: ft.questionCount,
    passPercent: attempts.passPercent,
    unlockCycle: attempts.unlockCycle,
    attemptsUsed: attempts.attemptsUsed,
    attemptsAllowed: attempts.attemptsAllowed,
    // `lessons_incomplete` là chưa mở (hướng người học học nốt các bài), không phải khóa; lý do chưa biết vẫn là khóa.
    locked: attempts.lockReason != null && attempts.lockReason !== 'lessons_incomplete',
    lockReason: attempts.lockReason ?? null,
    starsEarnedSinceLock: attempts.starsEarnedSinceLock,
    starsRequiredToUnlock: attempts.starsRequiredToUnlock,
    passed: attempts.finalTestStatus === 'passed',
    recommendedLessons,
  };
}

/** Lượt thi gần nhất đã nộp và chưa đạt: nguồn của "bài nên ôn". */
export const lastFailedAttemptId = (attempts: FinalTestAttemptsDto): string | null => {
  const failed = attempts.attempts.filter((a) => a.status === 'submitted' && a.passed === false);
  return failed.length ? failed[failed.length - 1]!.attemptId : null;
};

export const toFinalTestPaper = (dto: FinalTestPaperDto, topicId: string): FinalTestPaper => ({
  attemptId: dto.attemptId,
  topicId,
  // Giữ đủ câu server gửi. Câu nghe thiếu audioUrl vẫn hiện, nút phát tắt; không tra audio từ dữ liệu Bài học.
  questions: [...dto.questions]
    .sort((a, b) => a.position - b.position)
    .map((q) => ({
      questionId: q.questionId,
      vocabId: q.vocabId,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      audioUrl: q.audioUrl ?? null,
      hint: q.hint ?? null,
      answerLength: q.answerLength ?? null,
    })),
});

/** Kết quả nộp; `status` là trạng thái Topic sau lượt này (đã ghép ở repository). */
export const toFinalTestResult = (dto: ResultDto, status: FinalTestStatus): FinalTestResult => ({
  attemptId: dto.attemptId,
  topicId: dto.topicId,
  attemptNumber: dto.attemptNumber,
  score: dto.score,
  correctCount: dto.correctCount,
  totalCount: dto.totalCount,
  passed: dto.passed,
  attemptedAt: dto.submittedAt,
  status,
  recommendedLessons: toRecommended(dto.recommendedLessons),
  unlockedTopic: dto.unlockedTopic ? { topicId: dto.unlockedTopic.topicId, name: dto.unlockedTopic.name, order: dto.unlockedTopic.orderIndex } : null,
  wordsAddedToReview: dto.wordsAddedToReview,
});

/** Trạng thái dựng tạm từ kết quả khi không đọc lại được Topic (mất mạng ngay sau khi nộp). */
export function statusFromResult(dto: ResultDto, previous: Pick<FinalTestStatus, 'topicName' | 'topicOrder' | 'starsRequiredToUnlock' | 'passPercent' | 'questionCount'>): FinalTestStatus {
  const locked = !dto.passed && dto.topicStatus === 'locked';
  return {
    topicId: dto.topicId,
    ...previous,
    unlockCycle: dto.unlockCycle,
    attemptsUsed: dto.attemptNumber,
    attemptsAllowed: dto.attemptNumber + dto.attemptsRemaining,
    locked,
    lockReason: locked ? 'final_test_failed' : null,
    starsEarnedSinceLock: 0,
    passed: dto.passed,
    recommendedLessons: toRecommended(dto.recommendedLessons),
  };
}
