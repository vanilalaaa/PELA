import React, { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, ChatBubble, Chip, IconButton, Mascot, ProgressBar, Screen } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { confetti } from '../../../core/ui/brand/brandSvgs';
import { useTheme } from '../../../core/ui/theme';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import type { RootStackParamList } from '../../../app/navigation/types';
import { attemptsLeft, missingToPass, outcome } from '../application/finalTestUseCases';
import type { RecommendedLesson } from '../application/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Kết quả Final Test: 26 Đạt · 26b Trượt còn lượt · 26c Khoá (Figma 628:16433 / 16541 / 16680; UC-07, BR-10, BR-20).
 * Không có sao (BR-10). Số lượt, ngưỡng, x/y sao lấy từ server (FLOW-1). Chặn Back về màn câu hỏi.
 */
export function FinalTestResultScreen() {
  const nav = useNavigation<Nav>();
  const p = useRoute<RouteProp<RootStackParamList, 'FinalTestResult'>>().params;
  const kind = p.result ? outcome(p.result) : 'locked';
  const toRoadmap = () => nav.navigate('Main', { screen: 'Roadmap', params: { topicId: p.result?.unlockedTopic?.topicId ?? p.topicId } });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      toRoadmap();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (kind === 'passed') return <Passed />;
  if (kind === 'retry') return <Retry onRoadmap={toRoadmap} />;
  return <Locked onRoadmap={toRoadmap} />;
}

function useParams() {
  return useRoute<RouteProp<RootStackParamList, 'FinalTestResult'>>().params;
}

function StatCards({ correct, total }: { correct: number; total: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  return (
    <View style={styles.stats}>
      <View style={[styles.stat, { backgroundColor: theme.tones.mint.bg }]}>
        <Text style={[theme.typeScale.h1, { color: theme.tones.mint.fg }]}>{`${correct}/${total}`}</Text>
        <Text style={[theme.typeScale.captionBold, { color: theme.tones.mint.fg }]}>{t('finalTest.result.correct')}</Text>
      </View>
      <View style={[styles.stat, { backgroundColor: theme.tones.sky.bg }]}>
        <Text style={[theme.typeScale.h1, { color: theme.tones.sky.fg }]}>{`${pct}%`}</Text>
        <Text style={[theme.typeScale.captionBold, { color: theme.tones.sky.fg }]}>{t('finalTest.result.accuracy')}</Text>
      </View>
    </View>
  );
}

/** 26 Đạt: không có sao (BR-10); từ của chủ đề vào ôn tập hằng ngày (BR-20); Topic sau mở khoá. */
function Passed() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const p = useParams();
  const r = p.result!;
  return (
    <View style={styles.flex}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={theme.colors.bgPrimarySubtle} />
            <Stop offset="1" stopColor={theme.colors.bgCanvas} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#g)" />
      </Svg>
      <View style={styles.confetti} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SvgXml xml={confetti.xml} width="100%" height="100%" preserveAspectRatio="xMidYMin slice" />
      </View>
      <Screen
        transparent
        contentStyle={styles.gap14}
        footer={
          <Button
            label={t('finalTest.result.continue')}
            size="lg"
            fullWidth
            onPress={() => nav.navigate('Main', { screen: 'Roadmap', params: { topicId: r.unlockedTopic?.topicId ?? p.topicId } })}
            testID="ft-result-continue"
          />
        }
      >
        <View style={[styles.banner, { backgroundColor: theme.colors.successBg }]} accessibilityRole="header">
          <PelaIcon name="Success" size={30} />
          <View style={styles.flex}>
            <Text style={[theme.typeScale.h3, { color: theme.colors.successFg }]}>{t('finalTest.result.passedBanner')}</Text>
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.successFg }]}>
              {t('finalTest.result.topicLabel', { order: r.status.topicOrder, name: r.status.topicName })}
            </Text>
          </View>
        </View>
        <View style={styles.hero}>
          <Mascot pose="celebrate" width={140} />
          <Text style={[theme.typeScale.h1, styles.centerText, { color: theme.colors.textPrimary }]}>
            {t('finalTest.result.passedTitle', { topic: r.status.topicName })}
          </Text>
        </View>
        <StatCards correct={r.correctCount} total={r.totalCount} />
        {r.wordsAddedToReview > 0 ? (
          <Text style={[theme.typeScale.body, styles.centerText, { color: theme.colors.textSecondary }]}>
            {t('finalTest.result.wordsAdded', { count: r.wordsAddedToReview })}
          </Text>
        ) : null}
        {r.unlockedTopic ? (
          <View style={[styles.card, styles.unlockRow, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
            <PelaIcon name="Unlock" size={28} />
            <View style={styles.flex}>
              <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]}>{t('finalTest.result.unlocked')}</Text>
              <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>
                {t('finalTest.result.topicLabel', { order: r.unlockedTopic.order, name: r.unlockedTopic.name })}
              </Text>
            </View>
          </View>
        ) : null}
      </Screen>
    </View>
  );
}

/** Thanh điểm có vạch ngưỡng đạt (26b). */
function ScoreThresholdBar({ score, passPercent }: { score: number; passPercent: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={styles.scoreWrap} accessible accessibilityLabel={t('finalTest.result.scoreA11y', { score, pass: passPercent })}>
      <View style={[styles.markerLabel, { left: `${passPercent}%` }]}>
        <Text style={[theme.typeScale.captionBold, { color: theme.colors.textPrimary }]}>{t('finalTest.result.need', { percent: passPercent })}</Text>
      </View>
      <View style={styles.barRow}>
        <ProgressBar progress={score / 100} />
        <View style={[styles.marker, { left: `${passPercent}%`, backgroundColor: theme.colors.textPrimary }]} />
      </View>
    </View>
  );
}

function LessonList({ lessons, onOpen }: { lessons: RecommendedLesson[]; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <>
      {lessons.map((l) => (
        <Pressable
          key={l.lessonId}
          onPress={() => onOpen(l.lessonId)}
          accessibilityRole="button"
          accessibilityLabel={t('finalTest.result.lessonA11y', { order: l.order, title: l.title, count: l.missedCount })}
          style={styles.lessonRow}
          testID={`ft-lesson-${l.order}`}
        >
          <PelaIcon name="Lesson" size={22} />
          <Text style={[theme.typeScale.bodyBold, styles.flex, { color: theme.colors.textPrimary }]}>
            {t('finalTest.result.lesson', { order: l.order, title: l.title })}
          </Text>
          <UIIcon name="CaretRight" size={16} color={theme.colors.iconDefault} />
        </Pressable>
      ))}
    </>
  );
}

/** 26b Trượt, còn lượt: nút chính ôn bài nhiều lỗi nhất, nút phụ thi lại ngay (A1). */
function Retry({ onRoadmap }: { onRoadmap: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const p = useParams();
  const r = p.result!;
  const left = attemptsLeft(r.status);
  const [first, ...rest] = r.recommendedLessons;
  const missing = missingToPass(r.correctCount, r.totalCount, r.status.passPercent);
  return (
    <Screen
      contentStyle={styles.gap14}
      footer={
        <>
          {first ? (
            <Button
              label={t('finalTest.result.reviewLesson', { title: first.title })}
              size="lg"
              fullWidth
              onPress={() => nav.navigate('LessonSession', { lessonId: first.lessonId, from: 'roadmap' })}
              testID="ft-review-first"
            />
          ) : null}
          <Button
            label={t('finalTest.result.retryNow', { count: left })}
            size="lg"
            fullWidth
            variant={first ? 'secondary' : 'primary'}
            onPress={() => nav.replace('FinalTestIntro', { topicId: p.topicId })}
            testID="ft-retry"
          />
        </>
      }
    >
      <IconButton variant="ghost" accessibilityLabel={t('common.close')} renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />} onPress={onRoadmap} />
      <View style={styles.greeting}>
        <Mascot pose="comfort" width={100} />
        <View style={styles.flex}>
          <ChatBubble message={t('finalTest.result.retryBubble')} size="sm" />
        </View>
      </View>
      <Text style={[theme.typeScale.h1, { color: theme.colors.textPrimary }]} accessibilityRole="header">
        {t('finalTest.result.retryTitle')}
      </Text>
      <Chip label={t('finalTest.attemptsLeft', { left, total: r.status.attemptsAllowed })} tone="sky" />
      <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
        <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('finalTest.result.yourScore')}</Text>
        <ScoreThresholdBar score={r.score} passPercent={r.status.passPercent} />
        <View style={styles.between}>
          <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>
            {t('finalTest.result.scoreLine', { score: r.score, correct: r.correctCount, total: r.totalCount })}
          </Text>
          {missing > 0 ? <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{t('finalTest.result.missing', { count: missing })}</Text> : null}
        </View>
      </View>
      {rest.length > 0 ? (
        <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
          <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('finalTest.result.reviewList')}</Text>
          <LessonList lessons={rest} onOpen={(id) => nav.navigate('LessonSession', { lessonId: id, from: 'roadmap' })} />
        </View>
      ) : null}
    </Screen>
  );
}

/** 26c Khoá: x/y sao từ server (FLOW-1); ôn bài nhiều lỗi nhất (BR-20: học lại bài của Topic khoá tính đủ sao). */
function Locked({ onRoadmap }: { onRoadmap: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const p = useParams();
  const s = p.status;
  const lessons = p.result?.recommendedLessons ?? s.recommendedLessons;
  const [first, ...rest] = lessons;
  const missing = Math.max(s.starsRequiredToUnlock - s.starsEarnedSinceLock, 0);
  const { home } = useUseCases();
  const summary = useSnapshotResource('home', home.snapshots, home.getSummary);
  const challengeDone = summary.data?.challenge.status === 'completed';
  const challengeType = summary.data?.challenge.type ?? 'daily';
  return (
    <Screen contentStyle={styles.gap14}>
      <IconButton variant="ghost" accessibilityLabel={t('common.close')} renderIcon={(c, sz) => <UIIcon name="Close" size={sz} color={c} />} onPress={onRoadmap} />
      <View style={styles.hero}>
        <View style={styles.bubbleRight}>
          <View style={[styles.bubble, { backgroundColor: theme.colors.warnBg }]}>
            <Text style={[theme.typeScale.bodyBold, { color: theme.colors.warnFg }]}>{t('finalTest.locked.bubble')}</Text>
          </View>
        </View>
        <View style={styles.lockArt}>
          <Mascot pose="comfort" width={116} />
          <UIIcon name="Lock" size={80} color={theme.colors.warnFg} />
        </View>
        <Text style={[theme.typeScale.h1, styles.centerText, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('finalTest.locked.title')}
        </Text>
        <Text style={[theme.typeScale.body, styles.centerText, { color: theme.colors.textSecondary }]}>
          {t('finalTest.locked.subtitle', { count: s.attemptsAllowed, topic: s.topicName })}
        </Text>
      </View>
      <View style={[styles.lockCard, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
        <View style={styles.unlockRow}>
          <UIIcon name="Lock" size={40} color={theme.colors.warnFg} />
          <View style={styles.flex}>
            <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]}>{t('finalTest.intro.title', { topic: s.topicName })}</Text>
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.warnFg }]}>{t('finalTest.locked.status', { count: s.attemptsAllowed })}</Text>
          </View>
        </View>
        <View
          style={styles.gap6}
          accessible
          accessibilityLabel={t('finalTest.locked.starsA11y', { earned: s.starsEarnedSinceLock, required: s.starsRequiredToUnlock })}
        >
          <View style={styles.between}>
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.textSecondary }]}>{t('finalTest.locked.starsLabel')}</Text>
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.starFg }]}>{`${s.starsEarnedSinceLock}/${s.starsRequiredToUnlock}`}</Text>
          </View>
          <ProgressBar progress={s.starsRequiredToUnlock > 0 ? s.starsEarnedSinceLock / s.starsRequiredToUnlock : 0} tone="amber" />
        </View>
        <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('finalTest.locked.missing', { count: missing })}</Text>
        {first ? (
          <Button
            variant="star"
            fullWidth
            label={t('finalTest.result.reviewLesson', { title: first.title })}
            renderLeftIcon={(_c, sz) => <PelaIcon name="Star" size={sz} />}
            onPress={() => nav.navigate('LessonSession', { lessonId: first.lessonId, from: 'roadmap' })}
            testID="ft-locked-review"
          />
        ) : null}
      </View>
      {rest.length > 0 ? (
        <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
          <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('finalTest.result.reviewList')}</Text>
          <LessonList lessons={rest} onOpen={(id) => nav.navigate('LessonSession', { lessonId: id, from: 'roadmap' })} />
        </View>
      ) : null}
      <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
        <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('finalTest.locked.otherWays')}</Text>
        <OtherWay icon="Listening" label={t('finalTest.locked.listening')} onPress={() => nav.navigate('ListeningTopics')} testID="ft-way-listening" />
        <OtherWay icon="Pen" label={t('finalTest.locked.writing')} onPress={() => nav.navigate('WritingHub')} testID="ft-way-writing" />
        {challengeDone ? null : (
          <OtherWay
            icon="Star"
            label={t(`finalTest.locked.challenge.${challengeType}`)}
            onPress={() => nav.navigate('ChallengeSession', { type: challengeType })}
            testID="ft-way-challenge"
          />
        )}
      </View>
    </Screen>
  );
}

function OtherWay({ icon, label, onPress, testID }: { icon: 'Listening' | 'Pen' | 'Star'; label: string; onPress: () => void; testID: string }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.lessonRow} testID={testID}>
      {icon === 'Pen' ? <UIIcon name="Pen" size={22} color={theme.colors.bgPrimary} /> : icon === 'Listening' ? <UIIcon name="Volume" size={22} color={theme.colors.bgPrimary} /> : <PelaIcon name="Star" size={22} />}
      <Text style={[theme.typeScale.bodyBold, styles.flex, { color: theme.colors.textPrimary }]}>{label}</Text>
      <UIIcon name="CaretRight" size={16} color={theme.colors.iconDefault} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap6: { gap: 6 },
  gap14: { gap: 14 },
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
  confetti: { position: 'absolute', left: 0, right: 0, top: 60, height: 400 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 24 },
  hero: { alignItems: 'center', gap: 8 },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2, padding: 16, borderRadius: 24 },
  card: { gap: 8, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 20 },
  lockCard: { gap: 12, padding: 18, borderRadius: 24 },
  unlockRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  scoreWrap: { paddingTop: 22 },
  barRow: { justifyContent: 'center' },
  marker: { position: 'absolute', width: 2, height: 22, marginLeft: -1, borderRadius: 1 },
  markerLabel: { position: 'absolute', top: 0, transform: [{ translateX: -30 }] },
  lessonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  bubbleRight: { alignSelf: 'stretch', alignItems: 'flex-end', paddingRight: 24 },
  bubble: { maxWidth: 240, paddingHorizontal: 16, paddingVertical: 12, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomRightRadius: 20, borderBottomLeftRadius: 6 },
  lockArt: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
});
