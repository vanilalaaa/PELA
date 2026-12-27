import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Avatar, Badge, Button, IconButton, ProgressBar, RankBadge, Screen, StarRating, StatPill } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { formatDayMonth } from '../../../core/ui/logic/dateFormat';
import type { RootStackParamList } from '../../../app/navigation/types';
import type { CefrLevel } from '../../../domain/types';
import type { TopicView } from '../../roadmap/application/roadmapUseCases';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import type { ChallengeCard as ChallengeCardData } from '../application/homeUseCases';
import { ProgressRing } from './ProgressRing';
import { useHomeViewModel } from './useHomeViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const TIER = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 } as const satisfies Record<CefrLevel, number>;

/**
 * 16 Home (Figma 619:15230, SRS 4.2.3, USE-2). Thẻ thử thách mở thẳng phiên Daily/Weekly (1 chạm); không
 * hứa số sao cố định (FLOW-2), số câu lấy từ dữ liệu (FLOW-15), đã làm hôm nay thì hiện tóm tắt (GAP-9).
 * Phần "Tuần này của bạn" trên Figma chưa có nguồn dữ liệu (GAP-50).
 */
export function HomeScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useHomeViewModel();
  // Cỡ chữ lớn: thẻ tiến độ xếp dọc để thanh kỹ năng không bị bóp.
  const stacked = useWindowDimensions().fontScale >= 1.3;
  const s = vm.summary;
  const tier = s ? t(`cefr.tier.${s.cefrLevel}`) : '';
  const weekdays = t('home.weekday', { returnObjects: true }) as string[];

  const header = (
    <View style={styles.header}>
      <Avatar name={vm.initialSource || t('home.you')} tone="amber" size={48} source={vm.avatarUrl ? { uri: vm.avatarUrl } : undefined} />
      <View style={styles.flex}>
        <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t(`home.greeting.${vm.dayPart}`, { name: vm.name ?? t('home.you') })}
        </Text>
        <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>
          {t('home.date', { weekday: weekdays[vm.now.getDay()] ?? '', date: formatDayMonth(vm.now, i18n.language) })}
        </Text>
      </View>
      <View>
        <IconButton
          variant="ghost"
          accessibilityLabel={vm.unread > 0 ? t('home.notificationsUnread', { count: vm.unread }) : t('home.notifications')}
          renderIcon={(_c, size) => <PelaIcon name="Bell" size={size} />}
          onPress={() => nav.navigate('NotificationInbox')}
          testID="home-inbox"
        />
        {vm.unread > 0 ? (
          <View style={styles.bellBadge} pointerEvents="none">
            <Badge count={vm.unread} ring testID="home-inbox-badge" />
          </View>
        ) : null}
      </View>
    </View>
  );

  const goRoadmap = (topicId?: string) => nav.navigate('Main', { screen: 'Roadmap', params: topicId ? { topicId } : undefined });

  return (
    <Screen
      edges={['top']}
      header={header}
      contentStyle={{ gap: theme.spacing.md }}
      refreshControl={
        s ? <RefreshControl refreshing={vm.refreshing} onRefresh={() => void vm.refresh()} tintColor={theme.colors.bgPrimary} colors={[theme.colors.bgPrimary]} /> : undefined
      }
      testID="home-screen"
    >
      {vm.stale ? <StaleNotice online={vm.online} onRetry={() => void vm.refresh()} /> : null}
      {vm.status === 'loading' || vm.status === 'offline' || vm.status === 'network' || vm.status === 'unknown' ? (
        <LearningStateView kind={vm.status} onRetry={() => void vm.refresh()} retrying={vm.refreshing} loadingLabel={t('learning.state.loading')} />
      ) : s ? (
        <>
          <View style={styles.chips}>
            <View
              style={styles.rankChip}
              accessible
              accessibilityLabel={t('home.tierA11y', { tier })}
            >
              <RankBadge tier={TIER[s.cefrLevel]} width={22} />
              <Text style={[theme.typeScale.captionBold, styles.noShrink, { color: theme.colors.textLink }]} numberOfLines={1} textBreakStrategy="simple">
                {tier}
              </Text>
            </View>
            <StatPill kind="star" value={s.starTotal} bare />
            <Pressable
              onPress={() => nav.navigate('Streak')}
              accessibilityRole="button"
              accessibilityLabel={t('home.streakA11y', { count: s.currentStreak })}
              style={styles.tap}
              testID="home-streak"
            >
              <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <StatPill kind="streak" value={s.currentStreak} bare />
              </View>
            </Pressable>
          </View>

          {vm.status === 'empty' ? (
            <LearningStateView kind="empty" />
          ) : (
            <>
              <Pressable
                onPress={() => goRoadmap()}
                accessibilityRole="button"
                accessibilityLabel={vm.overallPercent === null ? t('home.progress.title', { tier }) : t('home.progress.a11y', { tier, percent: vm.overallPercent })}
                style={[styles.progressCard, stacked ? styles.progressStacked : null, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}
                testID="home-progress"
              >
                {vm.overallPercent === null ? null : (
                  <ProgressRing percent={vm.overallPercent} accessibilityLabel={t('home.progress.ringA11y', { percent: vm.overallPercent })} />
                )}
                <View style={[stacked ? styles.stretch : styles.flex, styles.gap8]}>
                  <View style={styles.row}>
                    <Text style={[theme.typeScale.micro, styles.upper, styles.flex, { color: theme.colors.textTertiary }]}>
                      {t('home.progress.eyebrow')}
                    </Text>
                    <UIIcon name="CaretRight" size={16} color={theme.colors.iconDefault} />
                  </View>
                  <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>{t('home.progress.title', { tier })}</Text>
                  {vm.skills.map((sk) => (
                    <View key={sk.key} style={[styles.row, styles.gap8]} testID={`home-skill-${sk.key}`}>
                      <Text style={[theme.typeScale.captionBold, styles.skillLabel, { color: theme.colors.textSecondary }]}>
                        {t(`home.skill.${sk.key}`)}
                      </Text>
                      <View style={[styles.flex, styles.barMin]}>
                        <ProgressBar progress={sk.percent / 100} height={6} label={undefined} />
                      </View>
                      <Text style={[theme.typeScale.captionBold, styles.percent, { color: theme.colors.textPrimary }]}>{sk.percent}%</Text>
                    </View>
                  ))}
                </View>
              </Pressable>

              {vm.continueLesson ? (
                <View
                  style={[styles.continueCard, { backgroundColor: theme.colors.bgPrimarySubtle, borderColor: theme.colors.borderAccent }]}
                  testID="home-continue"
                >
                  <Text style={[theme.typeScale.micro, styles.upper, { color: theme.colors.textLink }]}>{t('home.continue.eyebrow')}</Text>
                  <View style={styles.gap2}>
                    <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]}>
                      {t('home.continue.topic', { order: vm.continueLesson.topicOrder, name: vm.continueLesson.topicName })}
                    </Text>
                    <Text style={[theme.typeScale.bodyBold, { color: theme.colors.textSecondary }]}>
                      {t('home.continue.lesson', {
                        order: vm.continueLesson.lessonOrder,
                        count: vm.continueLesson.lessonCount,
                      })}
                    </Text>
                  </View>
                  <ProgressBar
                    progress={(vm.continueLesson.lessonOrder - 1) / Math.max(vm.continueLesson.lessonCount, 1)}
                    height={10}
                  />
                  <Button
                    label={t('home.continue.cta')}
                    fullWidth
                    renderLeftIcon={(_c, size) => <PelaIcon name="Play" size={size} />}
                    onPress={() => nav.navigate('LessonSession', { lessonId: vm.continueLesson!.lessonId, from: 'home' })}
                    testID="home-continue-cta"
                  />
                </View>
              ) : null}

              {vm.challenge ? (
                <ChallengeCard
                  card={vm.challenge}
                  stacked={stacked}
                  onOpen={() => nav.navigate('ChallengeSession', { type: vm.challenge!.type })}
                />
              ) : null}

              {vm.topics && vm.topics.length > 0 ? (
                <>
                  <View style={styles.sectionHead}>
                    <Text style={[theme.typeScale.h3, styles.flex, { color: theme.colors.textPrimary }]} accessibilityRole="header">
                      {t('home.topics.title')}
                    </Text>
                    <Pressable onPress={() => goRoadmap()} accessibilityRole="link" hitSlop={12} testID="home-see-all">
                      <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textLink }]}>{t('home.topics.seeAll')}</Text>
                    </Pressable>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.topicRow}
                    style={styles.topicScroll}
                  >
                    {vm.topics.map((topic) => (
                      <TopicCard key={topic.topicId} topic={topic} onPress={() => goRoadmap(topic.topicId)} />
                    ))}
                  </ScrollView>
                </>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}

function ChallengeCard({ card, onOpen, stacked }: { card: ChallengeCardData; onOpen: () => void; stacked: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const color = theme.colors.starFg;
  const finished = card.state === 'done' || card.state === 'queued';
  const title =
    finished
      ? t(`home.challenge.done.${card.type}`)
      : card.state === 'resume'
        ? t('home.challenge.resume', { count: card.remaining })
        : card.dueCount > 0
          ? t('home.challenge.startDue', { count: card.questionCount, due: card.dueCount })
          : t('home.challenge.start', { count: card.questionCount });
  const progress = finished ? 1 : card.state === 'resume' ? card.progress : 0;
  const cta = (
    <Button
      size="sm"
      variant="secondary"
      label={t(`home.challenge.cta.${finished ? 'review' : card.state}`)}
      onPress={onOpen}
      testID="home-challenge-cta"
    />
  );
  return (
    <View style={[styles.challengeCard, { backgroundColor: theme.colors.starBg }]} testID={`home-challenge-${card.state}`}>
      <View style={[styles.row, styles.gap12]}>
        <PelaIcon name="Star" size={32} />
        <View style={[styles.flex, styles.gap2]}>
          <Text style={[theme.typeScale.micro, styles.upper, { color }]}>{t(`home.challenge.eyebrow.${card.type}`)}</Text>
          <Text style={[theme.typeScale.bodyStrong, { color }]}>{title}</Text>
          {card.state === 'done' ? (
            <View accessible accessibilityLabel={t('home.challenge.earnedA11y', { count: card.starsEarned, max: card.maxStars })}>
              <StarRating value={card.starsEarned} max={card.maxStars} size={18} />
            </View>
          ) : (
            <Text style={[theme.typeScale.captionBold, { color }]}>
              {/* Làm xong offline: sao do server tính sau khi đồng bộ (BR-23), dùng lại câu của màn kết quả. */}
              {card.state === 'queued' ? t('challenge.result.starsPending') : t('home.challenge.maxStars', { count: card.maxStars })}
            </Text>
          )}
        </View>
        {stacked ? null : cta}
      </View>
      {stacked ? <View style={styles.ctaStacked}>{cta}</View> : null}
      <ProgressBar progress={progress} tone="amber" height={8} />
    </View>
  );
}

function TopicCard({ topic, onPress }: { topic: TopicView; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const locked = topic.status === 'locked' && topic.lockReason === 'previous_topic';
  const current = topic.status === 'in_progress' || topic.status === 'available' || topic.lockReason === 'final_test_failed';
  const bg = locked ? theme.colors.bgDisabled : current ? theme.colors.bgPrimarySubtle : theme.colors.bgSurface;
  const caption = locked ? t('home.topics.notOpen') : t('home.topics.lessons', { done: topic.doneCount, count: topic.lessonCount });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('home.topics.a11y', { order: topic.order, name: topic.name, status: t(`roadmap.topic.status.${topic.status}`) })}
      style={[
        styles.topicCard,
        // Cỡ chữ hệ thống lớn: nới thẻ theo để tên Topic không bị ngắt giữa từ.
        { width: Math.round(110 * Math.max(1, fontScale)) },
        { backgroundColor: bg },
        current ? { borderWidth: 2, borderColor: theme.colors.borderAccent } : null,
        !locked && !current ? theme.elevation.sm : null,
      ]}
      testID={`home-topic-${topic.order}`}
    >
      {locked ? (
        <UIIcon name="Lock" size={24} color={theme.colors.textDisabled} />
      ) : topic.status === 'completed' ? (
        <PelaIcon name="Success" size={24} />
      ) : (
        <PelaIcon name="Lesson" size={24} />
      )}
      <Text style={[theme.typeScale.micro, styles.upper, { color: theme.colors.textTertiary }]}>{t('home.topics.eyebrow', { order: topic.order })}</Text>
      <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} numberOfLines={2}>
        {topic.name}
      </Text>
      <Text style={[theme.typeScale.captionBold, { color: locked ? theme.colors.textDisabled : theme.colors.textLink }]}>{caption}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bellBadge: { position: 'absolute', top: 2, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  gap2: { gap: 2 },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  upper: { textTransform: 'uppercase' },
  noShrink: { flexShrink: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, rowGap: 4 },
  // Chip trần (GAP-75): không khung/nền, chỉ huy chương + tên bậc.
  rankChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  // Streak bấm được: vùng chạm ≥ 44 (UI-3).
  tap: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  progressCard: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 20 },
  progressStacked: { flexDirection: 'column', alignItems: 'center' },
  stretch: { alignSelf: 'stretch' },
  barMin: { minWidth: 24 },
  skillLabel: { minWidth: 56, flexShrink: 1 },
  percent: { minWidth: 36, flexShrink: 0, textAlign: 'right' },
  continueCard: { gap: 10, padding: 16, borderRadius: 20, borderWidth: 2 },
  challengeCard: { gap: 10, padding: 16, borderRadius: 24 },
  sectionHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12, minHeight: 28 },
  ctaStacked: { alignSelf: 'flex-start' },
  topicScroll: { marginHorizontal: -20, flexGrow: 0 },
  topicRow: { gap: 10, paddingHorizontal: 20, paddingBottom: 6 },
  topicCard: { width: 110, gap: 4, padding: 12, borderRadius: 20 },
});
