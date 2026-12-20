import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { PracticeStackParamList } from '../../../app/navigation/types';
import {
  AnswerOption,
  AnswerSheet,
  Button,
  ConfirmDialog,
  IconButton,
  InlineBlank,
  Mascot,
  PlayButton,
  ProgressBar,
  Screen,
  SpeedToggle,
  StatPill,
  TranscriptToggle,
  WordChip,
} from '../../../core/ui/components';
import type { AnswerOptionState } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { ANSWER_LETTERS, PLAYBACK_RATES, dialogueSummary, evidenceLineIndex, splitBlank } from '../application';
import type { ListeningQuestion, ListeningQuestionType, ListeningTranscriptLine, OptionState } from '../application';
import { ListeningTranscriptPanel } from './ListeningTranscriptPanel';
import { useListeningSessionViewModel } from './useListeningSessionViewModel';

type Nav = NativeStackNavigationProp<PracticeStackParamList>;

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
 * chọn → Kiểm tra → sheet giải thích tiếng Việt → Tiếp tục (Listening.Answer.Explain). Câu hỏi và đáp án là dữ liệu tiếng
 * Anh, không đi qua i18n. Lời thoại và bản dịch chỉ mở được sau khi đã trả lời. Điểm và sao do server tính (BR-23).
 */
export function ListeningSessionScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { clipId } = useRoute<RouteProp<PracticeStackParamList, 'ListeningSession'>>().params;
  const [confirmExit, setConfirmExit] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(0);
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
  const eyebrow = t('listening.session.eyebrow', { topic: vm.clip.topic }).toLocaleUpperCase();
  const letterOf = (i: number) => ANSWER_LETTERS[i]!;
  const replaysText = vm.audioError
    ? t('listening.session.audioError')
    : vm.replaysLeft > 0
      ? t('listening.session.replaysLeft', { count: vm.replaysLeft })
      : t('listening.session.noReplays');
  const replays = (
    <Text
      style={[theme.typeScale.caption, styles.centerText, { color: vm.audioError ? theme.colors.warnFg : theme.colors.textTertiary }]}
      accessibilityLiveRegion="polite"
      testID="listening-replays"
    >
      {replaysText}
    </Text>
  );
  const speed = <SpeedToggle rates={PLAYBACK_RATES} value={vm.rate} onChange={vm.setRate} testID="listening-speed" />;
  const feedback = vm.answered ? vm.feedback : null;
  const nextLabel = t(vm.isLast ? 'listening.session.finish' : 'listening.session.next');
  // Đáp án đúng (dữ liệu tiếng Anh) chỉ hiện trong sheet khi trả lời sai.
  const rightAnswer = feedback && !feedback.correct ? q.options[ANSWER_LETTERS.indexOf(feedback.correctAnswer)] : undefined;

  const question = (
    <Text style={[theme.typeScale.bodyLg, { color: theme.colors.textPrimary }]} testID="listening-question">
      {q.text}
    </Text>
  );
  const options = (
    <View style={[styles.options, { gap: q.type === 'choose_heard' && !vm.answered ? 10 : 8 }]}>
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
  );

  return (
    <View style={styles.flex}>
      <Screen
        edges={['top', 'bottom']}
        footerDivider
        contentStyle={[styles.content, q.type === 'fill_blank' ? styles.contentFill : null, feedback ? { paddingBottom: sheetHeight + 16 } : null]}
        header={
          // Header của Screen chỉ đệm xs phía trên, các màn làm bài khác đệm md: bù để thanh trên cùng một vị trí.
          <View style={[styles.topBar, { paddingTop: theme.spacing.md - theme.spacing.xs }]}>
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
            <StatPill kind="counter" value={vm.index + 1} text={`${vm.index + 1}/${vm.total}`} testID="listening-counter" />
          </View>
        }
        // Đã trả lời thì nút Tiếp tục nằm trong sheet; chưa có đáp án từ server (API-57) thì vẫn ở chân màn.
        footer={
          feedback ? undefined : vm.answered ? (
            <Button label={nextLabel} size="lg" fullWidth loading={vm.submitting} onPress={vm.next} testID="listening-next" />
          ) : (
            <Button label={t('listening.session.check')} size="lg" fullWidth disabled={!vm.choice} onPress={vm.check} testID="listening-check" />
          )
        }
        testID="listening-session"
      >
        <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]} testID="listening-eyebrow">
          {eyebrow}
        </Text>
        <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {heading}
        </Text>
        {q.type === 'dialogue_question' ? (
          <DialogueCard
            state={playState}
            progress={vm.progress}
            summary={dialogueSummary(vm.transcript)}
            onPlay={() => void vm.press()}
            speed={speed}
            replays={replays}
          />
        ) : (
          <View style={styles.player}>
            <PlayButton size={PLAY_SIZE[q.type]} state={playState} onPress={() => void vm.press()} testID="listening-play" />
            <View style={styles.speed}>
              {speed}
              {replays}
            </View>
          </View>
        )}

        {q.type === 'fill_blank' ? (
          <FillBlank question={q} choice={vm.choice} states={vm.optionStates} answered={vm.answered} onChoose={vm.choose} letterOf={letterOf} />
        ) : (
          <>
            {question}
            {options}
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
      {feedback ? (
        <AnswerSheet
          key={q.questionId}
          correct={feedback.correct}
          message={t(feedback.correct ? 'listening.session.correct' : 'listening.session.wrong')}
          answer={rightAnswer ? { label: t('listening.session.answerIs'), value: rightAnswer } : undefined}
          explanation={{ label: t('listening.session.explanation'), text: feedback.explanation }}
          summary={rightAnswer ? { label: t('listening.session.answerIs'), value: rightAnswer } : { label: t('listening.session.correctShort') }}
          expandLabel={t('listening.session.sheetExpand')}
          collapseLabel={t('listening.session.sheetCollapse')}
          continueLabel={nextLabel}
          continueLoading={vm.submitting}
          onContinue={vm.next}
          onHeightChange={setSheetHeight}
          testID="listening-explanation"
          continueTestID="listening-next"
        >
          {vm.transcript.length > 0 ? <TranscriptSection lines={vm.transcript} evidenceLine={evidenceLineIndex(q, vm.transcript)} /> : null}
        </AnswerSheet>
      ) : null}
    </View>
  );
}

/** 38d: thẻ hội thoại (nút phát 56, thanh tiến độ phát, "Linh & Nam · 3 lượt lời", chọn tốc độ). */
function DialogueCard({
  state,
  progress,
  summary,
  onPlay,
  speed,
  replays,
}: {
  state: 'idle' | 'playing' | 'disabled';
  progress: number;
  summary: ReturnType<typeof dialogueSummary>;
  onPlay: () => void;
  speed: React.ReactNode;
  replays: React.ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={[styles.dialogueCard, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]} testID="listening-dialogue-card">
      <View style={styles.dialogueTop}>
        <PlayButton size={56} glyph="play" state={state} onPress={onPlay} testID="listening-play" />
        <View style={styles.dialogueMeta}>
          <ProgressBar progress={progress} height={14} />
          {summary ? (
            <View style={styles.speakers}>
              <PelaIcon name="Friends" size={18} />
              <Text style={[theme.typeScale.captionBold, styles.flex, { color: theme.colors.textTertiary }]} testID="listening-dialogue-label">
                {t('listening.session.dialogueLabel', { names: summary.speakers.join(' & '), count: summary.turns })}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.speed}>
        {speed}
        {replays}
      </View>
    </View>
  );
}

/** Lời thoại trong sheet: nút mở/ẩn, rồi bảng lời thoại (bản dịch hiện dưới từng câu). */
function TranscriptSection({ lines, evidenceLine }: { lines: ListeningTranscriptLine[]; evidenceLine: number | null }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TranscriptToggle
        label={t(open ? 'listening.session.transcriptHide' : 'listening.session.transcriptShow')}
        open={open}
        onPress={() => setOpen((v) => !v)}
        testID="listening-transcript-toggle"
      />
      {open ? <ListeningTranscriptPanel lines={lines} evidenceLine={evidenceLine} /> : null}
    </>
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
      <View style={[styles.sentence, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]} testID="listening-question">
        <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>
          {/* Figma 38c: câu trích trong ngoặc kép. */}
          {hasBlank ? `“${before} ` : `“${before}”`}
        </Text>
        {hasBlank ? (
          // Ô trống đi cùng phần đuôi câu để dấu câu không rớt lẻ xuống dòng.
          <View style={styles.blankTail}>
            <InlineBlank value={picked} state={blankState} testID="listening-blank" />
            <Text style={[theme.typeScale.body, styles.tailText, { color: theme.colors.textSecondary }]}>{`${after}”`}</Text>
          </View>
        ) : null}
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

const styles = StyleSheet.create({
  // Chừa đáy rộng để ở cỡ chữ lớn, danh sách đáp án cuộn hết vẫn cách nút Kiểm tra (GAP-97).
  content: { gap: 12, paddingBottom: 32 },
  contentFill: { gap: 14 },
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  player: { alignItems: 'center', gap: 12, paddingTop: 2, paddingBottom: 4 },
  // Số lần nghe lại là chú thích của thanh tốc độ nên đi sát nó.
  speed: { alignItems: 'center', alignSelf: 'stretch', gap: 4 },
  options: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  blankTail: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  tailText: { flexShrink: 1 },
  sentence: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingVertical: 18 },
  dialogueCard: { alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  dialogueTop: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%' },
  dialogueMeta: { flex: 1, gap: 6 },
  speakers: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  centerAction: { alignSelf: 'center' },
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
});
