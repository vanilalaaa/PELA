import React, { useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { InlineAlert, ProgressBar, RankBadge, Screen, StatPill } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { MainTabParamList, RootStackParamList } from '../../../app/navigation/types';
import type { CefrLevel } from '../../../domain/types';
import type { TopicView } from '../application/roadmapUseCases';
import { LearningStateView, StaleNotice } from './LearningStates';
import { LessonPath, type OpenTarget } from './LessonPath';
import { useRoadmapViewModel } from './useRoadmapViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const TIER = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 } as const satisfies Record<CefrLevel, number>;

/**
 * 17 Roadmap (Figma 623:15445, biến thể mở Topic 759:39921/40175/40429; UC-06, BR-20). Mỗi Topic: thẻ tiêu đề
 * (luôn mở, không có nút thu/mở — GAP-75), đường học zig-zag, khiên Final Test. Topic khoá do trượt Final Test lượt 3 vẫn học
 * lại được bài và hiện x/y sao lấy từ server (FLOW-1).
 */
export function RoadmapScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useRoadmapViewModel();
  const route = useRoute<RouteProp<MainTabParamList, 'Roadmap'>>();
  const focusTopicId = route.params?.topicId;

  // Chọn Topic ở Home → cuộn để đầu Topic đó nằm ở đầu màn. Vị trí = y của khối Topic trong danh sách + y của
  // danh sách trong vùng cuộn; xong thì xoá tham số để lần sau chọn lại cùng Topic vẫn cuộn.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const listY = useRef(0);
  const topicY = useRef(new Map<string, number>());
  const [layoutTick, setLayoutTick] = useState(0);
  useEffect(() => {
    if (!focusTopicId || vm.status !== 'ready') return undefined;
    const y = topicY.current.get(focusTopicId);
    if (y === undefined) return undefined;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: listY.current + y, animated: false });
      nav.setParams({ topicId: undefined } as never);
    }, 50);
    return () => clearTimeout(timer);
  }, [focusTopicId, vm.status, layoutTick, nav]);
  // Ước lượng ban đầu (màn − 2 lề) để đường học không nhảy khi đo xong.
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width - theme.spacing.screenGutter * 2);
  const level = vm.cefrLevel;
  const tier = level ? t(`cefr.tier.${level}`) : '';

  const header = level ? (
    <View style={styles.header}>
      <View style={styles.headTitle} accessible accessibilityLabel={t('home.tierA11y', { tier })}>
      <RankBadge tier={TIER[level]} width={36} />
      <View style={styles.flex}>
        <Text style={[theme.typeScale.buttonMd, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {tier}
        </Text>
        {vm.overallPercent !== null ? (
          <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]}>
            {t('roadmap.header.progress', { percent: vm.overallPercent })}
          </Text>
        ) : null}
      </View>
      </View>
      <View style={styles.headChips}>
        {vm.starTotal !== null ? <StatPill kind="star" value={vm.starTotal} bare /> : null}
        {vm.streak !== null ? <StatPill kind="streak" value={vm.streak} bare /> : null}
      </View>
    </View>
  ) : null;

  const nextLevel = level ? LEVELS[LEVELS.indexOf(level) + 1] : undefined;

  return (
    <Screen
      edges={['top']}
      header={header}
      contentStyle={{ gap: theme.spacing.lg }}
      refreshControl={
        vm.topics ? (
          <RefreshControl refreshing={vm.refreshing} onRefresh={() => void vm.refresh()} tintColor={theme.colors.bgPrimary} colors={[theme.colors.bgPrimary]} />
        ) : undefined
      }
      onScrollView={(v) => {
        scrollRef.current = v;
      }}
      testID="roadmap-screen"
    >
      {vm.stale ? <StaleNotice online={vm.online} onRetry={() => void vm.refresh()} /> : null}
      {vm.status !== 'ready' ? (
        <LearningStateView kind={vm.status} onRetry={() => void vm.refresh()} retrying={vm.refreshing} loadingLabel={t('learning.state.loading')} />
      ) : (
        <View
          style={{ gap: theme.spacing.lg }}
          onLayout={(e) => {
            setWidth(e.nativeEvent.layout.width);
            listY.current = e.nativeEvent.layout.y;
            setLayoutTick((n) => n + 1);
          }}
        >
          {vm.topics!.map((topic) => (
            <View
              key={topic.topicId}
              onLayout={(e) => {
                topicY.current.set(topic.topicId, e.nativeEvent.layout.y);
                if (topic.topicId === focusTopicId) setLayoutTick((n) => n + 1);
              }}
            >
              <TopicSection
                topic={topic}
                width={width}
                open={vm.openFor(topic.topicId)}
                onOpen={(target) => vm.setOpen(topic.topicId, target)}
                onLesson={(lessonId) => nav.navigate('LessonSession', { lessonId, from: 'roadmap' })}
                onFinalTest={() => nav.navigate('FinalTestIntro', { topicId: topic.topicId })}
              />
            </View>
          ))}
          {level ? (
            <View style={[styles.goal, { backgroundColor: theme.colors.infoBg }]} testID="roadmap-goal">
              <PelaIcon name="Finish" size={34} />
              <View style={[styles.flex, styles.gap2]}>
                <Text style={[theme.typeScale.micro, styles.upper, { color: theme.colors.textLink }]}>{t('roadmap.goal.eyebrow')}</Text>
                <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textLink }]}>{t('roadmap.goal.title', { tier })}</Text>
                <Text style={[theme.typeScale.caption, { color: theme.colors.textLink }]}>
                  {nextLevel ? t('roadmap.goal.body', { next: t(`cefr.tier.${nextLevel}`) }) : t('roadmap.goal.bodyTop')}
                </Text>
              </View>
              {nextLevel ? <RankBadge tier={TIER[nextLevel]} width={40} /> : null}
            </View>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

function TopicSection({
  topic,
  width,
  open,
  onOpen,
  onLesson,
  onFinalTest,
}: {
  topic: TopicView;
  width: number;
  open: OpenTarget;
  onOpen: (target: OpenTarget) => void;
  onLesson: (lessonId: string) => void;
  onFinalTest: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={styles.topic} testID={`roadmap-topic-${topic.order}`}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={t('roadmap.topic.a11y', {
          order: topic.order,
          name: topic.name,
          done: topic.doneCount,
          count: topic.lessonCount,
          status: t(`roadmap.topic.status.${topic.status}`),
        })}
        style={[styles.topicHead, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}
        testID={`roadmap-topic-head-${topic.order}`}
      >
        {topic.status === 'completed' ? (
          <PelaIcon name="Success" size={28} />
        ) : topic.status === 'locked' ? (
          <UIIcon name="Lock" size={26} color={theme.colors.textDisabled} />
        ) : (
          <PelaIcon name="Lesson" size={28} />
        )}
        <View style={styles.flex}>
          <Text style={[theme.typeScale.micro, styles.upper, { color: theme.colors.textTertiary }]}>{t('roadmap.topic.eyebrow', { order: topic.order })}</Text>
          <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]}>{topic.name}</Text>
        </View>
        <View style={[styles.count, { backgroundColor: theme.colors.bgPrimarySubtle }]}>
          <Text style={[theme.typeScale.captionBold, { color: theme.colors.textLink }]}>
            {t('roadmap.topic.lessons', { done: topic.doneCount, count: topic.lessonCount })}
          </Text>
        </View>
      </View>

      {topic.unlock ? (
        <InlineAlert
          message={t('roadmap.failed.title')}
          detail={t('roadmap.failed.body')}
          action={
            <View style={styles.unlock} accessible accessibilityLabel={t('roadmap.failed.progress', { earned: topic.unlock.earned, required: topic.unlock.required })}>
              <ProgressBar progress={topic.unlock.progress} tone="amber" height={8} />
              <Text style={[theme.typeScale.captionBold, styles.center, { color: theme.colors.starFg }]}>
                {t('roadmap.failed.progress', { earned: topic.unlock.earned, required: topic.unlock.required })}
              </Text>
            </View>
          }
          testID={`roadmap-unlock-${topic.order}`}
        />
      ) : null}

      {topic.lockReason === 'previous_topic' ? (
        <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{t('roadmap.topic.lockedPrevious')}</Text>
      ) : null}
      {width > 0 ? (
        <LessonPath topic={topic} width={width} open={open} onOpen={onOpen} onLesson={onLesson} onFinalTest={onFinalTest} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap2: { gap: 2 },
  upper: { textTransform: 'uppercase' },
  center: { textAlign: 'center' },
  // Chip sao/streak luôn cùng một hàng; tên bậc và "% lộ trình" co lại / xuống dòng (360dp, chữ lớn).
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8 },
  headTitle: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  headChips: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 0 },
  topic: { gap: 12 },
  topicHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 20, minHeight: 44 },
  count: { minHeight: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
  unlock: { width: 88, gap: 4 },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 24 },
});
