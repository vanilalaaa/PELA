import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useLearnerStats } from '../../../app/hooks/useLearnerStats';
import type { RootStackParamList } from '../../../app/navigation/types';
import {
  AnswerOption,
  AnswerSheet,
  Button,
  ConfirmDialog,
  IconButton,
  InlineAlert,
  Mascot,
  ProgressBar,
  Screen,
  StatPill,
  type AnswerOptionState,
} from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { BlankSentence, LetterTiles, ListenPanel, PromptCard, QuestionTitle, WordCard } from '../../practice/presentation/QuestionParts';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { hasNoDueCards, mcqDirection, provisionalScore, slotCount, wordsToReview, type ChallengeOpenError } from '../application/challengeSession';
import type { ChallengeQuestion } from '../application/types';
import { ChallengeResultView } from './ChallengeResultView';
import { useChallengeViewModel, type ChallengeFeedback } from './useChallengeViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type ViewModel = ReturnType<typeof useChallengeViewModel>;
const KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * 36 Thử thách (UC-08 Daily, UC-09 Weekly): mỗi câu làm một lần, hiện đúng/sai (chấm tạm, API-59), hết câu thì nộp
 * đáp án thô để server chấm lại (BR-23). ✕ / Back: xác nhận thoát, câu đã trả lời được giữ trong ngày.
 */
export function ChallengeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { type } = useRoute<RouteProp<RootStackParamList, 'ChallengeSession'>>().params;
  const vm = useChallengeViewModel(type);
  const stats = useLearnerStats();
  const [confirmExit, setConfirmExit] = useState(false);
  const asking = vm.item !== null;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!asking) return false;
      setConfirmExit(true);
      return true;
    });
    return () => sub.remove();
  }, [asking]);

  const close = () => (asking ? setConfirmExit(true) : nav.goBack());
  const closeButton = (
    <IconButton
      variant="ghost"
      accessibilityLabel={t('challenge.exit')}
      renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />}
      onPress={close}
      testID="challenge-close"
    />
  );

  if (vm.error) {
    return (
      <Screen>
        {closeButton}
        <OpenErrorView error={vm.error} onRetry={vm.retry} onBack={() => nav.goBack()} onOpen={(next) => nav.replace('ChallengeSession', { type: next })} />
      </Screen>
    );
  }
  if (!vm.session) {
    return (
      <Screen>
        {closeButton}
        <LearningStateView kind="loading" />
      </Screen>
    );
  }
  const session = vm.session;

  if (!vm.item) {
    const graded = vm.outcome?.kind === 'graded' ? vm.outcome.result : null;
    const completed = session.status === 'completed';
    if (graded || completed || vm.outcome?.kind === 'queued') {
      const done = graded ?? (completed ? session : null);
      return (
        <ChallengeResultView
          type={session.type}
          date={session.challengeDate}
          score={done ? { correct: done.correctCount ?? 0, total: done.totalCount } : provisionalScore(session, vm.answers)}
          stars={done ? { earned: done.starsEarned ?? 0, max: done.maxStars } : null}
          streak={graded?.currentStreak ?? stats?.currentStreak ?? null}
          review={graded?.reviewWords ?? (vm.answers.length > 0 ? wordsToReview(session, vm.answers) : vm.savedReview)}
          online={vm.online}
          onSyncNow={vm.syncNow}
          onDone={() => nav.goBack()}
        />
      );
    }
    return (
      <Screen testID="challenge-submitting">
        {closeButton}
        {vm.expired || vm.incomplete ? (
          <View style={styles.message} testID={vm.expired ? 'challenge-expired' : 'challenge-incomplete'}>
            <Mascot pose="comfort" width={100} />
            <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>
              {t(vm.dayPassed ? 'challenge.dayPassed' : vm.expired ? (vm.gone === 'notFound' ? 'challenge.notFound' : 'challenge.expired') : 'challenge.incomplete')}
            </Text>
            <View style={styles.action}><Button label={t('challenge.expiredAction')} onPress={() => void vm.restartExpired()} testID="challenge-restart" /></View>
          </View>
        ) : vm.submitFailed ? (
          <View style={styles.message}>
            <Mascot pose="comfort" width={100} />
            <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('challenge.submitFailed')}</Text>
            <View style={styles.action}><Button label={t('common.retry')} variant="secondary" onPress={vm.retrySubmit} testID="challenge-retry-submit" /></View>
          </View>
        ) : (
          <LearningStateView kind="loading" loadingLabel={t('challenge.submitting')} />
        )}
      </Screen>
    );
  }

  const item = vm.item;
  const checkable = item.correctAnswer !== null;
  return (
    <View style={styles.flex}>
      <Screen
        contentStyle={styles.content}
        footerDivider
        footer={
          vm.feedback ? null : (
            <Button
              label={t(checkable ? 'lesson.check' : 'challenge.next')}
              size="lg"
              fullWidth
              disabled={!vm.canCheck}
              onPress={vm.check}
              testID="challenge-check"
            />
          )
        }
      >
        <View style={styles.topBar}>
          {closeButton}
          <View style={styles.flex}>
            <ProgressBar progress={vm.progress} tone="amber" height={10} />
          </View>
          {/* Bộ đếm câu thay pill sao; loại thử thách chỉ hiện ở Hub và Kết quả, sao chỉ ở Kết quả (GAP-97). */}
          <StatPill kind="counter" value={vm.position} text={`${vm.position}/${session.totalCount}`} testID="challenge-counter" />
        </View>
        {hasNoDueCards(session) && vm.position === 1 ? <InlineAlert tone="info" message={t('challenge.noDue')} testID="challenge-no-due" /> : null}
        <QuestionTitle title={t(titleKey(item))} />
        <QuestionBody key={item.itemId} vm={vm} item={item} />
      </Screen>
      {vm.feedback ? <Feedback feedback={vm.feedback} onContinue={vm.continueAfterFeedback} /> : null}
      <ConfirmDialog
        visible={confirmExit}
        title={t('challenge.exitTitle')}
        message={t('challenge.exitMessage')}
        cancelLabel={t('challenge.exitCancel')}
        confirmLabel={t('challenge.exitConfirm')}
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => {
          setConfirmExit(false);
          vm.leave();
          nav.goBack();
        }}
        renderIcon={(c, sz) => <UIIcon name="Logout" size={sz} color={c} />}
        testID="challenge-exit-dialog"
      />
    </View>
  );
}

function titleKey(item: ChallengeQuestion) {
  if (item.type !== 'mcq') return `lesson.question.title.${item.type}`;
  const direction = mcqDirection(item);
  return direction === 'toMeaning' ? 'lesson.question.title.mcq' : `challenge.mcqTitle.${direction ?? 'generic'}`;
}

function QuestionBody({ vm, item }: { vm: ViewModel; item: ChallengeQuestion }) {
  const locked = vm.feedback !== null;
  const answered = vm.feedback?.answer ?? null;
  const selected = vm.selection?.kind === 'option' ? vm.selection.value : null;
  const optionState = (o: string): AnswerOptionState => {
    if (!vm.feedback) return o === selected ? 'selected' : 'idle';
    if (o === item.correctAnswer) return 'correct';
    return o === answered ? 'wrong' : 'disabled';
  };
  const options = (
    <View style={styles.options}>
      {item.options.map((o, i) => (
        <AnswerOption
          key={o}
          keyLabel={KEYS[i]}
          label={o}
          state={optionState(o)}
          onPress={locked ? undefined : () => vm.select({ kind: 'option', value: o })}
          testID={`challenge-option-${i}`}
        />
      ))}
    </View>
  );

  switch (item.type) {
    case 'mcq':
      return (
        <>
          {mcqDirection(item) === 'toMeaning' ? (
            <WordCard
              word={item.prompt}
              vocab={item.word ? { ipa: item.word.ipa, partOfSpeech: item.word.partOfSpeech, audioUrl: item.audioUrl } : null}
              playing={vm.playing}
              onPlay={() => void vm.play(item.audioUrl)}
            />
          ) : (
            <PromptCard text={item.prompt} />
          )}
          {options}
        </>
      );
    case 'listen_choose':
      return (
        <>
          <ListenPanel url={item.audioUrl} playing={vm.playing} rate={vm.rate} error={vm.audioError} onPlay={() => void vm.play(item.audioUrl)} onRate={vm.setRate} />
          {options}
        </>
      );
    case 'spelling':
      return (
        <>
          <PromptCard text={item.prompt} />
          <LetterTiles
            slots={slotCount(item)}
            options={item.options}
            picked={vm.selection?.kind === 'letters' ? vm.selection.picked : []}
            onChange={(picked) => vm.select({ kind: 'letters', picked })}
            locked={locked}
          />
        </>
      );
    case 'fill_blank':
      return (
        <BlankSentence
          prompt={item.prompt}
          options={item.options}
          hint={item.hint}
          value={selected}
          state={!vm.feedback ? 'idle' : vm.feedback.correct ? 'correct' : 'wrong'}
          onChange={(v) => vm.select(v === null ? null : { kind: 'option', value: v })}
          locked={locked}
        />
      );
  }
}

/** Bảng đúng/sai (Figma 645:18838, 645:18978). Giải thích: nghĩa, IPA, từ loại, ví dụ (API-59). */
function Feedback({ feedback, onContinue }: { feedback: ChallengeFeedback; onContinue: () => void }) {
  const { t } = useTranslation();
  const { item, correct } = feedback;
  const w = item.word;
  const meta = w
    ? [w.ipa, w.partOfSpeech ? t(`lesson.pos.${w.partOfSpeech}`, { defaultValue: w.partOfSpeech }) : null].filter(Boolean).join(' · ')
    : '';
  const explanation = w
    ? [`${w.word}${meta ? ` (${meta})` : ''}: ${w.meaning}.`, w.exampleSentence ? t('challenge.feedback.example', { sentence: w.exampleSentence }) : null]
        .filter(Boolean)
        .join(' ')
    : null;
  const message = t(correct ? 'challenge.feedback.correct' : 'challenge.feedback.wrong');
  return (
    <AnswerSheet
      correct={correct}
      message={message}
      answer={correct || item.correctAnswer === null ? undefined : { label: t('lesson.feedback.answerIs'), value: item.correctAnswer }}
      explanation={explanation ? { label: t('lesson.feedback.explanation'), text: explanation } : undefined}
      summary={{ label: t(correct ? 'challenge.feedback.correctShort' : 'challenge.feedback.wrongShort') }}
      expandLabel={t('lesson.feedback.expand')}
      collapseLabel={t('lesson.feedback.collapse')}
      continueLabel={t('lesson.feedback.continue')}
      onContinue={onContinue}
      testID={`challenge-feedback-${correct ? 'correct' : 'wrong'}`}
      continueTestID="challenge-continue"
    />
  );
}

function OpenErrorView({
  error,
  onRetry,
  onBack,
  onOpen,
}: {
  error: ChallengeOpenError;
  onRetry: () => void;
  onBack: () => void;
  onOpen: (type: 'daily' | 'weekly') => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (error === 'offline' || error === 'network' || error === 'unknown') {
    return <LearningStateView kind={error} onRetry={onRetry} offlineBody={t('practiceHub.offlineBody')} />;
  }
  const action =
    error === 'weeklyToday'
      ? { label: t('challenge.openError.weeklyToday.action'), run: () => onOpen('weekly') }
      : error === 'weeklyNotToday'
        ? { label: t('challenge.openError.weeklyNotToday.action'), run: () => onOpen('daily') }
        : { label: t('challenge.done.back'), run: onBack };
  return (
    <View style={styles.message} testID={`challenge-error-${error}`}>
      <Mascot pose="reassure" width={100} />
      <Text style={[theme.typeScale.h3, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
        {t(`challenge.openError.${error}.title`)}
      </Text>
      <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t(`challenge.openError.${error}.body`)}</Text>
      <View style={styles.action}><Button label={action.label} onPress={action.run} testID="challenge-error-action" /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 14 },
  options: { gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  message: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  action: { alignSelf: 'center' },
});
