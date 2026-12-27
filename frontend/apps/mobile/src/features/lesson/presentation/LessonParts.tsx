import React from 'react';
import { useTranslation } from 'react-i18next';
import { AnswerSheet } from '../../../core/ui/components';
import { lessonExplanation } from '../application/explanation';
import type { LessonQuestionItem } from '../application/types';
import type { AnswerOutcome } from '../application/lessonSession';

/** Sheet đúng/sai của Lesson. Sai lần 3: chữ riêng (FLOW-18). */
export function FeedbackSheet({
  outcome,
  item,
  answer,
  onContinue,
}: {
  outcome: AnswerOutcome;
  item: LessonQuestionItem;
  answer: string;
  onContinue: () => void;
}) {
  const { t } = useTranslation();
  const ok = outcome.kind === 'correct';
  // Lời giải thích (API-62): loại từ dịch như thẻ từ (`lesson.pos.*`).
  const posLabel = (pos: string) => t(`lesson.pos.${pos}`, { defaultValue: pos });
  const explanationText = lessonExplanation(item, ok, answer, posLabel)
    .map((l) => t(`lesson.explain.${l.key}`, l.params))
    .join('\n');
  return (
    <AnswerSheet
      correct={ok}
      message={ok ? t('lesson.feedback.correct') : outcome.kind === 'revealed' ? t('lesson.feedback.revealed') : t('lesson.feedback.wrong')}
      answer={outcome.kind === 'correct' ? undefined : { label: t('lesson.feedback.answerIs'), value: outcome.correctAnswer }}
      explanation={explanationText ? { label: t('lesson.feedback.explanation'), text: explanationText } : undefined}
      summary={ok ? { label: t('lesson.feedback.correctShort') } : { label: t('lesson.feedback.answerIs'), value: outcome.correctAnswer }}
      scrollMaxHeight={277}
      expandLabel={t('lesson.feedback.expand')}
      collapseLabel={t('lesson.feedback.collapse')}
      continueLabel={t('lesson.feedback.continue')}
      onContinue={onContinue}
      testID={`lesson-feedback-${outcome.kind}`}
      continueTestID="lesson-continue"
    />
  );
}
