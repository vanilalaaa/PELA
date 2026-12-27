import React from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AnswerOption, ChoiceCard, Input, RankBadge } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import type { CefrLevel } from '../../../domain/types';
import { CEFR_LEVELS, OCCUPATION_OTHER_MAX, isOccupationOtherValid, type SurveyDraft, type SurveyStep } from '../application/survey';
import { DAILY_GOAL_MINUTES, INTERESTS, LEARNING_GOALS, OCCUPATIONS } from '../application/types';
import { OPTION_KEYS, TIER_OF_LEVEL } from './surveyOptions';

export interface SurveyQuestionHandlers {
  goalsFull: boolean;
  setOccupation: (occupation: SurveyDraft['occupation']) => void;
  setOccupationOther: (text: string) => void;
  toggleGoal: (goal: SurveyDraft['learningGoals'][number]) => void;
  toggleInterest: (interest: SurveyDraft['interests'][number]) => void;
  setDailyGoal: (minutes: SurveyDraft['dailyGoalMinutes']) => void;
  setLevel: (level: CefrLevel) => void;
}

/**
 * Thân một câu khảo sát (nhãn "Câu n/N", tiêu đề, gợi ý, các lựa chọn), dùng chung cho 09 Khảo sát (onboarding) và màn sửa
 * Hồ sơ học tập. `question` là câu thật (0–4); `current`/`total` là số thứ tự hiện trên màn.
 */
export function SurveyQuestion({
  question,
  current,
  total,
  draft,
  vm,
}: {
  question: SurveyStep;
  current: number;
  total: number;
  draft: SurveyDraft;
  vm: SurveyQuestionHandlers;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const otherInvalid = draft.occupation === 'other' && draft.occupationOther.length > 0 && !isOccupationOtherValid(draft.occupationOther);
  return (
    <>
      <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]}>
        {t('onboarding.survey.questionLabel', { current, total })}
      </Text>
      <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]} accessibilityRole="header">
        {t(`onboarding.survey.q${question + 1}.title`)}
      </Text>
      {question === 1 || question === 2 ? (
        <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]} accessibilityLiveRegion="polite">
          {question === 1 && vm.goalsFull ? t('onboarding.survey.q2.full') : t(`onboarding.survey.q${question + 1}.hint`)}
        </Text>
      ) : null}

      {question === 0 ? (
        <View style={styles.list} accessibilityRole="radiogroup">
          {OCCUPATIONS.map((o, i) => (
            <AnswerOption
              key={o}
              keyLabel={OPTION_KEYS[i]}
              label={t(`onboarding.survey.q1.${o}`)}
              state={draft.occupation === o ? 'selected' : 'idle'}
              onPress={() => vm.setOccupation(o)}
              testID={`survey-occupation-${o}`}
            />
          ))}
          {draft.occupation === 'other' ? (
            <Input
              label={t('onboarding.survey.q1.otherLabel')}
              placeholder={t('onboarding.survey.q1.otherPlaceholder')}
              value={draft.occupationOther}
              onChangeText={vm.setOccupationOther}
              maxLength={OCCUPATION_OTHER_MAX}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => Keyboard.dismiss()}
              errorMessage={otherInvalid ? t('onboarding.survey.q1.otherBlank') : undefined}
              testID="survey-occupation-other"
            />
          ) : null}
        </View>
      ) : null}

      {question === 1 ? (
        <View style={styles.list}>
          {LEARNING_GOALS.map((g) => (
            <ChoiceCard
              key={g}
              multiple
              tall
              title={t(`onboarding.survey.q2.${g}`)}
              selected={draft.learningGoals.includes(g)}
              disabled={vm.goalsFull}
              onPress={() => vm.toggleGoal(g)}
              testID={`survey-goal-${g}`}
            />
          ))}
        </View>
      ) : null}

      {question === 2 ? (
        <View style={styles.grid}>
          {INTERESTS.map((i) => (
            <View key={i} style={styles.cell}>
              <ChoiceCard
                multiple={false}
                centered
                title={t(`onboarding.survey.q3.${i}`)}
                selected={draft.interests.includes(i)}
                onPress={() => vm.toggleInterest(i)}
                testID={`survey-interest-${i}`}
              />
            </View>
          ))}
        </View>
      ) : null}

      {question === 3 ? (
        <View style={styles.list} accessibilityRole="radiogroup">
          {DAILY_GOAL_MINUTES.map((m) => (
            <ChoiceCard
              key={m}
              title={t('onboarding.survey.q4.minutes', { count: m })}
              description={t(`onboarding.survey.q4.desc${m}`)}
              selected={draft.dailyGoalMinutes === m}
              onPress={() => vm.setDailyGoal(m)}
              testID={`survey-minutes-${m}`}
            />
          ))}
        </View>
      ) : null}

      {question === 4 ? (
        <View style={styles.list} accessibilityRole="radiogroup">
          {CEFR_LEVELS.map((l) => (
            <ChoiceCard
              key={l}
              tall
              leading={<RankBadge tier={TIER_OF_LEVEL[l]} />}
              title={t(`cefr.tier.${l}`)}
              description={t(`onboarding.survey.q5.${l}`)}
              selected={draft.selfAssessedLevel === l}
              onPress={() => vm.setLevel(l)}
              testID={`survey-level-${l}`}
            />
          ))}
          <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{t('onboarding.survey.q5.hint')}</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  // Hai cột bằng nhau (Figma 169 + 12 + 169); chữ dài thì xuống dòng trong ô.
  cell: { width: '48%', flexDirection: 'row' },
});
