import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AnswerOption, Button, Chip, ConfirmDialog, IconButton, Screen, type AnswerOptionState } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { turtleSlow } from '../../../core/ui/brand/brandSvgs';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { capitalize, countKinds, highlight, vocabOf } from '../application/lessonView';
import type { LessonCardItem, LessonQuestionItem } from '../application/types';
import { BlankSentence, LessonTopBar, LetterTiles, ListenPanel, PromptCard, QuestionHeader, SpeakerButton, WordCard } from '../../practice/presentation/QuestionParts';
import { FeedbackSheet } from './LessonParts';
import { useLessonViewModel } from './useLessonViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * Phiên học Lesson (UC-06): 18 Intro → 19 Thẻ từ / 20 Trắc nghiệm / 21 Nghe chọn / 22 Ghép chữ / 23 Điền từ →
 * 24 Kết quả. Sai thì hiện đáp án, câu về cuối hàng; sai 3 lần thì tính qua (BR-21, FLOW-18). ✕ / Back: xác nhận
 * thoát, tiến độ đã lưu (Lesson.Practice.Resume).
 */
export function LessonScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { lessonId, from } = useRoute<RouteProp<RootStackParamList, 'LessonSession'>>().params;
  const [confirmExit, setConfirmExit] = useState(false);
  const vm = useLessonViewModel(lessonId, (content, r) =>
    nav.replace('LessonResult', {
      lessonId,
      lessonOrder: content.lessonOrder,
      sessionId: r.sessionId,
      from,
      correct: r.correct,
      total: r.total,
      provisionalStars: r.provisionalStars,
      kinds: countKinds(content),
    }),
  );

  const askExit = () => {
    if (vm.phase === 'learn') setConfirmExit(true);
    else nav.goBack();
  };
  // Back Android trong lúc học: hỏi trước khi thoát.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (vm.phase !== 'learn') return false;
      setConfirmExit(true);
      return true;
    });
    return () => sub.remove();
  }, [vm.phase]);

  const exitDialog = (
    <ConfirmDialog
      visible={confirmExit}
      title={t('lesson.exitTitle')}
      message={t('lesson.exitMessage')}
      cancelLabel={t('lesson.exitCancel')}
      confirmLabel={t('lesson.exitConfirm')}
      onCancel={() => setConfirmExit(false)}
      onConfirm={() => {
        setConfirmExit(false);
        vm.leave();
        nav.goBack();
      }}
      renderIcon={(c, sz) => <UIIcon name="Logout" size={sz} color={c} />}
      testID="lesson-exit-dialog"
    />
  );

  if (vm.error || vm.phase === 'loading' || !vm.content) {
    return (
      <Screen>
        <IconButton
          variant="ghost"
          accessibilityLabel={t('lesson.exit')}
          renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />}
          onPress={() => nav.goBack()}
        />
        {vm.error === 'locked' || vm.error === 'notFound' ? (
          // Thử lại không đổi được kết quả: chỉ báo lý do, người học quay lại Lộ trình.
          <LearningStateView kind="unknown" errorBody={t(`lesson.error.${vm.error}`)} />
        ) : (
          <LearningStateView kind={vm.error ?? 'loading'} onRetry={vm.retry} offlineBody={t('lesson.offlineBody')} />
        )}
      </Screen>
    );
  }
  const content = vm.content;

  if (vm.phase === 'intro') {
    return (
      <Screen
        footer={<Button label={t('lesson.intro.start')} size="lg" fullWidth onPress={vm.start} testID="lesson-start" />}
        contentStyle={styles.gap16}
      >
        <IconButton
          variant="ghost"
          accessibilityLabel={t('lesson.exit')}
          renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />}
          onPress={() => nav.goBack()}
          testID="lesson-close"
        />
        <View style={styles.introBody}>
          <View style={styles.center}>
            <PelaIcon name="Lesson" size={96} />
          </View>
          <View style={styles.introTitles}>
            <Text style={[theme.typeScale.captionBold, styles.upper, styles.centerText, { color: theme.colors.textTertiary }]}>
              {t('lesson.intro.topic', { order: content.topicOrder, name: content.topicName })}
            </Text>
            <Text style={[theme.typeScale.display, styles.centerText, { color: theme.colors.textPrimary }]} accessibilityRole="header">
              {t('lesson.intro.title', { order: content.lessonOrder })}
            </Text>
            <Text style={[theme.typeScale.body, styles.centerText, { color: theme.colors.textTertiary }]}>
              {t('lesson.intro.subtitle', { order: content.lessonOrder, count: content.lessonCount })}
            </Text>
          </View>
          <View style={[styles.introCard, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
            <View style={styles.introRow}>
              <PelaIcon name="Flashcards" size={24} />
              <Text style={[theme.typeScale.bodyBold, styles.flex, { color: theme.colors.textPrimary }]}>{t('lesson.intro.mix')}</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: theme.colors.bgDisabled }]} />
            <View style={styles.introRow}>
              <PelaIcon name="Grid" size={24} />
              <Text style={[theme.typeScale.bodyBold, styles.flex, { color: theme.colors.textPrimary }]}>{t('lesson.intro.formats')}</Text>
            </View>
          </View>
        </View>
      </Screen>
    );
  }

  const item = vm.item;
  if (!item) {
    // Đang nộp (finishing) hoặc vừa xong.
    return (
      <Screen>
        <LearningStateView kind="loading" loadingLabel={t('lesson.submitting')} />
      </Screen>
    );
  }

  if (item.kind === 'card') {
    return (
      <Screen
        contentStyle={styles.gap16}
        footerDivider
        footer={<Button label={t('lesson.card.next')} size="lg" fullWidth onPress={vm.nextCard} testID="lesson-next-card" />}
      >
        <LessonTopBar progress={vm.progress} position={vm.number.n} total={vm.number.total} onClose={askExit} />
        <FlashcardView item={item} playing={vm.playing} onPlay={(r) => void vm.play(item.vocab.audioUrl, r)} />
        {exitDialog}
      </Screen>
    );
  }

  return (
    <View style={styles.flex}>
      <Screen
        contentStyle={styles.gap16}
        footerDivider
        footer={
          vm.feedback ? null : (
            <Button label={t('lesson.check')} size="lg" fullWidth disabled={!vm.canCheck} onPress={vm.check} testID="lesson-check" />
          )
        }
      >
        <LessonTopBar progress={vm.progress} position={vm.number.n} total={vm.number.total} onClose={askExit} />
        <QuestionHeader
          eyebrow={t('lesson.question.eyebrow', { topic: vm.content?.topicName ?? '', order: vm.content?.lessonOrder ?? 0 })}
          title={t(`lesson.question.title.${item.type}`)}
        />
        <QuestionBody vm={vm} item={item} contentVocab={vocabOf(content, item.vocabId)} />
      </Screen>
      {vm.feedback ? (
        <FeedbackSheet outcome={vm.feedback.outcome} item={vm.feedback.item} answer={vm.feedback.answer} onContinue={vm.continueAfterFeedback} />
      ) : null}
      {exitDialog}
    </View>
  );
}

function QuestionBody({
  vm,
  item,
  contentVocab,
}: {
  vm: ReturnType<typeof useLessonViewModel>;
  item: LessonQuestionItem;
  contentVocab: ReturnType<typeof vocabOf>;
}) {
  const locked = vm.feedback !== null;
  const selected = vm.selection?.kind === 'option' ? vm.selection.value : null;
  const optionState = (o: string): AnswerOptionState => {
    if (!vm.feedback) return o === selected ? 'selected' : 'idle';
    const correct = vm.feedback.outcome.kind === 'correct' ? vm.feedback.answer : 'correctAnswer' in vm.feedback.outcome ? vm.feedback.outcome.correctAnswer : '';
    if (o === correct) return 'correct';
    if (o === vm.feedback.answer) return 'wrong';
    return 'disabled';
  };
  const options = (
    <View style={styles.gap12}>
      {item.options.map((o, i) => (
        <AnswerOption
          key={o}
          keyLabel={KEYS[i]}
          label={o}
          state={optionState(o)}
          onPress={locked ? undefined : () => vm.select({ kind: 'option', value: o })}
          testID={`lesson-option-${i}`}
        />
      ))}
    </View>
  );

  switch (item.type) {
    case 'mcq':
      return (
        <>
          <WordCard word={item.prompt} vocab={contentVocab} playing={vm.playing} onPlay={() => void vm.play(contentVocab?.audioUrl ?? null)} />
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
            slots={item.correctAnswer.length}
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
          state={!vm.feedback ? 'idle' : vm.feedback.outcome.kind === 'correct' ? 'correct' : 'wrong'}
          onChange={(v) => vm.select(v === null ? null : { kind: 'option', value: v })}
          locked={locked}
        />
      );
  }
}

/** 19 Thẻ từ mới: chip "TỪ MỚI", minh hoạ, từ, loa + loa chậm 0.5x, IPA · loại từ, nghĩa, ví dụ. */
function FlashcardView({ item, playing, onPlay }: { item: LessonCardItem; playing: boolean; onPlay: (rate: number) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const v = item.vocab;
  const meta = [v.ipa, v.partOfSpeech ? t(`lesson.pos.${v.partOfSpeech}`, { defaultValue: v.partOfSpeech }) : null].filter(Boolean).join(' · ');
  return (
    <>
      <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
        <Chip label={t('lesson.card.new')} tone="sky" />
        <View style={[styles.illustration, { backgroundColor: theme.colors.infoBg }]}>
          <PelaIcon name="Group" size={100} />
        </View>
        <View style={styles.wordRow}>
          <Text style={[theme.typeScale.numberLg, styles.flex, { color: theme.colors.textPrimary }]}>{capitalize(v.word)}</Text>
          <SpeakerButton url={v.audioUrl} playing={playing} onPlay={() => onPlay(1)} />
          <SlowButton disabled={!v.audioUrl} onPress={() => onPlay(0.5)} />
        </View>
        {meta ? <Text style={[theme.typeScale.body, { color: theme.colors.textTertiary }]}>{meta}</Text> : null}
        <Text style={[theme.typeScale.h2, { color: theme.colors.textBrand }]}>{v.meaning}</Text>
      </View>
      {v.exampleSentence ? (
        <View style={[styles.exampleCard, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
          <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('lesson.card.example')}</Text>
          <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>
            {highlight(v.exampleSentence, v.word).map((part, i) => (
              <Text key={i} style={part.hit ? { color: theme.colors.textBrand } : null}>
                {part.text}
              </Text>
            ))}
          </Text>
          {v.exampleMeaning ? <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{v.exampleMeaning}</Text> : null}
        </View>
      ) : null}
    </>
  );
}

/** Nút nghe chậm (rùa + nhãn 0.5x), Figma 624:15939. */
function SlowButton({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View>
      <IconButton
        variant="soft"
        disabled={disabled}
        accessibilityLabel={t('lesson.audio.playSlow')}
        renderIcon={() => <TurtleIcon />}
        onPress={onPress}
        testID="lesson-speaker-slow"
      />
      <View style={[styles.slowBadge, { backgroundColor: theme.colors.textBrand }]} pointerEvents="none">
        <Text style={[theme.typeScale.micro, { color: theme.colors.textOnPrimary }]}>0.5x</Text>
      </View>
    </View>
  );
}

function TurtleIcon() {
  return <SvgXml xml={turtleSlow.xml} width={30} height={30} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap12: { gap: 12 },
  gap16: { gap: 16 },
  upper: { textTransform: 'uppercase' },
  center: { alignItems: 'center' },
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
  introBody: { flexGrow: 1, justifyContent: 'center', gap: 18 },
  introTitles: { gap: 6, alignItems: 'center' },
  introCard: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 20 },
  introRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 4 },
  divider: { height: 1 },
  card: { gap: 10, padding: 16, borderRadius: 20 },
  illustration: { height: 150, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  exampleCard: { gap: 8, padding: 16, borderRadius: 20 },
  slowBadge: { position: 'absolute', left: 6, top: 34, height: 18, paddingHorizontal: 6, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
