import type { Schemas } from '@pela/api-contract';
import { toCefrLevel } from '../../../core/infrastructure/http/cefrMapper';
import type { CefrLevel } from '../../../domain/types';
import type { PlacementAttempt, PlacementQuestion, PlacementResult } from '../application/types';

export type AssessmentQuestionDto = Schemas['AssessmentQuestion'];

/** Câu đề: `fill_blank` giữ nguyên, `mcq` (chọn nghĩa của từ tiếng Anh) là `meaning`. */
export const toPlacementQuestion = (q: AssessmentQuestionDto): PlacementQuestion => ({
  questionId: q.questionId,
  kind: q.type === 'fill_blank' ? 'fill_blank' : 'meaning',
  text: q.prompt,
  options: q.options,
});

export const toPlacementAttempt = (dto: {
  attemptId: string;
  orientedLevel: CefrLevel;
  testedLevel: CefrLevel;
  questions: AssessmentQuestionDto[];
  deadlineAt: string;
  serverTime: string;
}): PlacementAttempt => ({
  attemptId: dto.attemptId,
  orientedLevel: dto.orientedLevel,
  testedLevel: dto.testedLevel,
  questions: [...dto.questions].sort((a, b) => a.position - b.position).map(toPlacementQuestion),
  deadline: dto.deadlineAt,
  serverTime: dto.serverTime,
});

export const toPlacementResult = (dto: Schemas['PlacementResult']): PlacementResult => ({
  attemptId: dto.attemptId,
  // Thiếu cấp định hướng thì suy từ cấp ra đề (cao hơn một bậc).
  orientedLevel: toCefrLevel(dto.orientedLevel) ?? toCefrLevel(dto.testedLevel) ?? 'A1',
  testedLevel: dto.testedLevel,
  score: dto.score,
  correctCount: dto.correctCount,
  totalQuestions: dto.totalQuestions,
  passed: dto.passed,
  placedLevel: dto.placedLevel,
  attemptedAt: dto.attemptedAt,
});
