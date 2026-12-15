import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../../app/navigation/types';
import {
  AnswerOption,
  Button,
  ConfirmDialog,
  IconButton,
  InlineBlank,
  Mascot,
  PlayButton,
  ProgressBar,
  Screen,
  SpeedToggle,
  WordChip,
} from '../../../core/ui/components';
import type { AnswerOptionState } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { ANSWER_LETTERS, PLAYBACK_RATES, splitBlank } from '../application';
import type { ListeningQuestion, ListeningQuestionType, OptionState, QuestionFeedback } from '../application';
import { useListeningSessionViewModel } from './useListeningSessionViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const OPTION_STATE: Record<OptionState, AnswerOptionState> = {
  idle: 'idle',
  selected: 'selected',
  correct: 'correct',
  wrong: 'wrong',
  dimmed: 'disabled',
};
const PLAY_SIZE: Record<ListeningQuestionType, 96 | 84 | 56> = { choose_heard: 96, fill_blank: 84, dialogue_question: 56 };

/**
 * 38 / 38c / 38d Nghe và trả lời (UC-11): ba dạng câu của một bài nghe. Luồng mỗi câu: nghe (nghe lại tối đa 3 lần) →
 * chọn → Kiểm tra → giải thích tiếng Việt → Tiếp tục (Listening.Answer.Explain). Câu hỏi và đáp án là dữ liệu tiếng
 * Anh, không đi qua i18n. Bản dịch và lời thoại chỉ có ở màn kết quả. Điểm và sao do server tính (BR-23).
 */
export function ListeningSessionScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { clipId } = useRoute<RouteProp<RootStackParamList, 'ListeningSession'>>().params;
  const [confirmExit, setConfirmExit] = useState(false);
  const vm = useListeningSessionViewModel(clipId, (clip, sessionId, outcome) => {
    nav.replace('ListeningResult', {
      clipId: clip.clipId,
      topic: clip.topic,
      sessionId,
      result: outcome.kind === 'graded' ? outcome.result : null,
      provisional: outcome.kind === 'queued' ? outcome.provisional : null,
    });
  });

  if (vm.load.kind !== 'ready' || !vm.clip || !vm.question) {
    const err = vm.load.kind === 'error' ? vm.load.error : null;
    return (
      <Screen edges={['top', 'bottom']} testID="listening-session-state">
        <View style={styles.topBar}>
          <IconButton
            variant="ghost"
            accessibilityLabel={t('common.back')}
            renderIcon={(c, s) => <UIIcon name="ArrowLeft" size={s} color={c} />}
            onPress={() => nav.goBack()}
            testID="listening-session-back"
          />
        </View>
        {err?.kind === 'audioNotReady' ? (
          <View style={styles.center} testID="listening-audio-not-ready">
            <Mascot pose="comfort" width={100} />
            <Text style={[theme.typeScale.h3, styles.centerText, { color: theme.colors.textPrimary }]}>{t('listening.session.audioNotReadyTitle')}</Text>
            <Text style={[theme.typeScale.body, styles.centerText, { color: theme.colors.textSecondary }]}>{t('listening.session.audioNotReadyBody')}</Text>
            <View style={styles.centerAction}>
              <Button label={t('listening.session.pickAnother')} variant="secondary" onPress={() => nav.goBack()} testID="listening-pick-another" />
            </View>
          </View>
        ) : (
          <LearningStateView
            kind={vm.load.kind === 'error' ? (err?.kind === 'offline' || err?.kind === 'network' ? err.kind : 'unknown') : 'loading'}
            onRetry={() => void vm.retry()}
            offlineBody={t('listening.session.offlineBody')}
          />
        )}
      </Screen>
    );
  }

  const q = vm.question;
  const playState = !vm.canPlay && vm.phase !== 'playing' && vm.phase !== 'paused' ? 'disabled' : vm.phase === 'playing' ? 'playing' : 'idle';
  const heading = t(`listening.session.heading.${q.type}`);
  const eyebrow = t('listening.session.eyebrow', { topic: vm.clip.topic, index: vm.index + 1, total: vm.total }).toLocaleUpperCase();
  const letterOf = (i: number) => ANSWER_LETTERS[i]!;

  return (
    <Screen
      edges={['top', 'bottom']}
      contentStyle={styles.content}
      header={
        <View style={styles.topBar}>
          <IconButton
            variant="ghost"
            accessibilityLabel={t('listening.session.exit')}
            renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />}
            onPress={() => setConfirmExit(true)}
            testID="listening-close"
          />
          <View style={styles.flex}>
            <ProgressBar progress={(vm.index + (vm.answered ? 1 : 0)) / Math.max(1, vm.total)} height={10} />
          </View>
        </View>
      }
      footer={
        vm.answered ? (
          <Button
            label={t(vm.isLast ? 'listening.session.finish' : 'listening.session.next')}
            size="lg"
            fullWidth
            loading={vm.submitting}
            onPress={vm.next}
            testID="listening-next"
          />
        ) : (
          <Button label={t('listening.session.check')} size="lg" fullWidth disabled={!vm.choice} onPress={vm.check} testID="listening-check" />
        )
      }
      testID="listening-session"
    >
      <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]} testID="listening-eyebrow">
        {eyebrow}
      </Text>
      <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]} accessibilityRole="header">
        {heading}
      </Text>

      {vm.answered && vm.feedback ? (
        <ExplanationBanner feedback={vm.feedback} />
      ) : (
        <View style={styles.player}>
          <PlayButton size={PLAY_SIZE[q.type]} state={playState} onPress={() => void vm.press()} testID="listening-play" />
          <SpeedToggle rates={PLAYBACK_RATES} value={vm.rate} onChange={vm.setRate} testID="listening-speed" />
          <Text
            style={[theme.typeScale.bodyBold, styles.centerText, { color: vm.audioError ? theme.colors.warnFg : theme.colors.textTertiary }]}
            accessibilityLiveRegion="polite"
            testID="listening-replays"
          >
            {vm.audioError
              ? t('listening.session.audioError')
              : vm.replaysLeft > 0
                ? t('listening.session.replaysLeft', { count: vm.replaysLeft })
                : t('listening.session.noReplays')}
          </Text>
        </View>
      )}

      {q.type === 'fill_blank' ? (
        <FillBlank question={q} choice={vm.choice} states={vm.optionStates} answered={vm.answered} onChoose={vm.choose} letterOf={letterOf} />
      ) : (
        <>
          <Text style={[theme.typeScale.bodyLg, { color: theme.colors.textPrimary }]} testID="listening-question">
            {q.text}
          </Text>
          <View style={styles.options}>
            {q.options.map((label, i) => (
              <AnswerOption
                key={letterOf(i)}
                keyLabel={letterOf(i)}
                label={label}
                state={OPTION_STATE[vm.optionStates[i] ?? 'idle']}
                onPress={() => vm.choose(letterOf(i))}
                testID={`listening-option-${letterOf(i)}`}
              />
            ))}
          </View>
        </>
      )}

      <ConfirmDialog
        visible={confirmExit}
        title={t('listening.session.exitTitle')}
        message={t('listening.session.exitMessage')}
        cancelLabel={t('listening.session.exitCancel')}
        confirmLabel={t('listening.session.exitConfirm')}
        destructive
        renderIcon={(c, sz) => <UIIcon name="Logout" size={sz} color={c} />}
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => {
          setConfirmExit(false);
          vm.leave();
          nav.goBack();
        }}
      />
    </Screen>
  );
}

/** 38c: câu có chỗ trống, chạm thẻ từ để điền; từ ở các lựa chọn A–D là dữ liệu tiếng Anh. */
function FillBlank({
  question,
  choice,
  states,
  answered,
  onChoose,
  letterOf,
}: {
  question: ListeningQuestion;
  choice: ReturnType<typeof useListeningSessionViewModel>['choice'];
  states: OptionState[];
  answered: boolean;
  onChoose: (letter: (typeof ANSWER_LETTERS)[number]) => void;
  letterOf: (i: number) => (typeof ANSWER_LETTERS)[number];
}) {
  const theme = useTheme();
  const { before, after, hasBlank } = splitBlank(question.text);
  const picked = choice ? question.options[ANSWER_LETTERS.indexOf(choice)] : undefined;
  const pickedState = answered ? states[ANSWER_LETTERS.indexOf(choice!)] : undefined;
  const blankState = !picked ? 'empty' : pickedState === 'correct' ? 'correct' : pickedState === 'wrong' ? 'wrong' : 'filled';
  return (
    <>
      <View style={[styles.sentence, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.card }]} testID="listening-question">
        <Text style={[theme.typeScale.bodyLg, styles.italic, { color: theme.colors.textPrimary }]}>
          {before}
          {hasBlank ? ' ' : ''}
        </Text>
        {hasBlank ? <InlineBlank value={picked} state={blankState} testID="listening-blank" /> : null}
        {after ? <Text style={[theme.typeScale.bodyLg, styles.italic, { color: theme.colors.textPrimary }]}>{after}</Text> : null}
      </View>
      <View style={styles.chips}>
        {question.options.map((label, i) => (
          <WordChip
            key={letterOf(i)}
            label={label}
            selected={choice === letterOf(i)}
            disabled={answered}
            onPress={() => onChoose(letterOf(i))}
            testID={`listening-option-${letterOf(i)}`}
          />
        ))}
      </View>
    </>
  );
}

/** 38b: giải thích tiếng Việt sau mỗi câu, đúng (mint) hoặc chưa đúng (coral); lời lẽ lịch sự theo quy ước. */
function ExplanationBanner({ feedback }: { feedback: QuestionFeedback }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const ok = feedback.correct;
  return (
    <View
      style={[styles.banner, { backgroundColor: ok ? theme.colors.successBg : theme.colors.warnBg, borderRadius: theme.radii.xl }]}
      accessible
      accessibilityLiveRegion="polite"
      testID="listening-explanation"
    >
      <Text style={[theme.typeScale.h3, { color: ok ? theme.colors.successFg : theme.colors.warnFg }]}>
        {t(ok ? 'listening.session.correct' : 'listening.session.wrong')}
      </Text>
      <Text style={[theme.typeScale.body, { color: theme.colors.textPrimary }]}>{feedback.explanation}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingBottom: 16 },
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  player: { alignItems: 'center', gap: 12, paddingVertical: 8 },
  options: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  sentence: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: 20 },
  italic: { fontStyle: 'italic' },
  banner: { padding: 16, gap: 6 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  centerAction: { alignSelf: 'center' },
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
});
