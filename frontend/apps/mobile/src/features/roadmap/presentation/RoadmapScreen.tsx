import React, { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, InlineAlert, ProgressBar, RankBadge, Screen, StatPill } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { MainTabParamList, RootStackParamList } from '../../../app/navigation/types';
import type { CefrLevel } from '../../../domain/types';
import type { LessonNode, TopicView } from '../application/roadmapUseCases';
import { LearningStateView, StaleNotice } from './LearningStates';
import { LessonPath } from './LessonPath';
import { useRoadmapViewModel } from './useRoadmapViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const TIER = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 } as const satisfies Record<CefrLevel, number>;

/**
 * 17 Roadmap (Figma 623:15445, biến thể mở Topic 759:39921/40175/40429; UC-06, BR-20). Mỗi Topic: thẻ tiêu đề
 * mở/đóng danh sách bài, đường học zig-zag, khiên Final Test. Topic khoá do trượt Final Test lượt 3 vẫn học
 * lại được bài và hiện x/y sao lấy từ server (FLOW-1).
 */
export function RoadmapScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const route = useRoute<RouteProp<MainTabParamList, 'Roadmap'>>();
  const vm = useRoadmapViewModel(route.params?.topicId);
  // Ước lượng ban đầu (màn − 2 lề) để đường học không nhảy khi đo xong.
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width - theme.spacing.screenGutter * 2);
  const level = vm.cefrLevel;
  const tier = level ? t(`cefr.tier.${level}`) : '';

  const header = level ? (
    <View style={styles.header}>
      <View style={styles.headTitle}>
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
      {vm.starTotal !== null ? <StatPill kind="star" value={vm.starTotal} /> : null}
      {vm.streak !== null ? <StatPill kind="streak" value={vm.streak} /> : null}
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
      testID="roadmap-screen"
    >
      {vm.stale ? <StaleNotice online={vm.online} onRetry={() => void vm.refresh()} /> : null}
      {vm.status !== 'ready' ? (
        <LearningStateView kind={vm.status} onRetry={() => void vm.refresh()} retrying={vm.refreshing} />
      ) : (
        <View style={{ gap: theme.spacing.lg }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {vm.topics!.map((topic) => (
            <TopicSection
              key={topic.topicId}
              topic={topic}
              width={width}
              expanded={vm.isExpanded(topic.topicId)}
              onToggle={() => vm.toggle(topic.topicId)}
              onLesson={(lessonId) => nav.navigate('LessonSession', { lessonId, from: 'roadmap' })}
              onFinalTest={() => nav.navigate('FinalTestIntro', { topicId: topic.topicId })}
            />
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
  expanded,
  onToggle,
  onLesson,
  onFinalTest,
}: {
  topic: TopicView;
  width: number;
  expanded: boolean;
  onToggle: () => void;
  onLesson: (lessonId: string) => void;
  onFinalTest: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const blocked = topic.lockReason === 'previous_topic';
  return (
    <View style={styles.topic} testID={`roadmap-topic-${topic.order}`}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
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
        <UIIcon name={expanded ? 'CaretUp' : 'CaretDown'} size={18} color={theme.colors.iconDefault} />
      </Pressable>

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

      {expanded ? (
        <View style={styles.list} testID={`roadmap-list-${topic.order}`}>
          {blocked ? (
            <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{t('roadmap.topic.lockedPrevious')}</Text>
          ) : null}
          {topic.lessons.map((lesson) => (
            <LessonRow key={lesson.lessonId} lesson={lesson} onPress={() => onLesson(lesson.lessonId)} />
          ))}
          <View style={styles.row} accessible accessibilityLabel={`${t('roadmap.final.title')}, ${t(`roadmap.final.state.${topic.finalTest.state}`)}`}>
            {topic.finalTest.state === 'passed' ? (
              <PelaIcon name="ShieldCheck" size={26} />
            ) : topic.finalTest.state === 'available' ? (
              <PelaIcon name="Exam" size={26} />
            ) : (
              <UIIcon name="Lock" size={26} color={theme.colors.textDisabled} />
            )}
            <View style={styles.flex}>
              <Text
                style={[
                  theme.typeScale.bodyStrong,
                  { color: topic.finalTest.state === 'locked' ? theme.colors.textDisabled : theme.colors.textPrimary },
                ]}
              >
                {t('roadmap.final.title')}
              </Text>
              <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>
                {topic.finalTest.state === 'passed'
                  ? t('roadmap.final.metaPassed', { count: topic.finalTest.questionCount })
                  : t('roadmap.final.meta', {
                      count: topic.finalTest.questionCount,
                      left: topic.finalTest.attemptsLeft,
                      total: topic.finalTest.attemptsAllowed,
                    })}
              </Text>
            </View>
            {topic.finalTest.state === 'available' ? (
              <Button size="sm" label={t('roadmap.lesson.learn')} onPress={onFinalTest} testID={`roadmap-final-cta-${topic.order}`} />
            ) : null}
          </View>
        </View>
      ) : null}

      {width > 0 ? <LessonPath topic={topic} width={width} onLesson={onLesson} onFinalTest={onFinalTest} /> : null}
    </View>
  );
}

function LessonRow({ lesson, onPress }: { lesson: LessonNode; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const locked = lesson.state === 'locked';
  const current = lesson.state === 'current';
  return (
    <View
      style={[styles.row, current ? { backgroundColor: theme.colors.bgPrimarySubtle } : null]}
      testID={`roadmap-row-${lesson.lessonId}`}
    >
      {lesson.state === 'done' ? (
        <PelaIcon name="Success" size={27} />
      ) : locked ? (
        <UIIcon name="Lock" size={26} color={theme.colors.textDisabled} />
      ) : (
        <PelaIcon name="PlayCircle" size={27} />
      )}
      <View style={styles.flex}>
        <Text style={[theme.typeScale.bodyStrong, { color: locked ? theme.colors.textDisabled : theme.colors.textPrimary }]} numberOfLines={1}>
          {lesson.title}
        </Text>
        <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>
          {t('roadmap.lesson.meta', { order: lesson.order, count: lesson.minutes })}
        </Text>
      </View>
      {locked ? null : (
        <Button
          size="sm"
          variant={current ? 'primary' : lesson.state === 'done' ? 'ghost' : 'soft'}
          label={t(lesson.state === 'done' ? 'roadmap.lesson.review' : lesson.resume ? 'roadmap.lesson.resume' : 'roadmap.lesson.learn')}
          accessibilityLabel={t('roadmap.lesson.a11y', { order: lesson.order, title: lesson.title, state: t(`roadmap.lesson.state.${lesson.state}`) })}
          onPress={onPress}
          testID={`roadmap-row-cta-${lesson.lessonId}`}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap2: { gap: 2 },
  upper: { textTransform: 'uppercase' },
  center: { textAlign: 'center' },
  // Chữ lớn: chip sao/streak xuống dòng dưới thay vì bóp tên bậc.
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingBottom: 8 },
  headTitle: { flexDirection: 'row', alignItems: 'center', gap: 10, flexGrow: 1, flexBasis: 140 },
  topic: { gap: 12 },
  topicHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 20, minHeight: 44 },
  count: { minHeight: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
  list: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  unlock: { width: 88, gap: 4 },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 24 },
});
