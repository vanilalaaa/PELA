import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { Button, Mascot, StarRating } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { LessonNode, TopicView } from '../application/roadmapUseCases';
import { lessonPathLayout, NODE_BOX, popoverLayout, type PathPoint } from './lessonPathLayout';

/** Mục đang mở thẻ: một bài hoặc khiên Final Test của Topic. */
export type OpenTarget = { kind: 'lesson'; lessonId: string } | { kind: 'final' } | null;

const RING_R = 38;
const RING_W = 5;
const CARD_EST = 120;

/**
 * Đường học zig-zag của một Topic (17 Roadmap, toạ độ theo Figma 759:40175, khung 350, bước 100). Node bài có vòng
 * tiến độ (rỗng / một phần / đầy / khoá); bấm node mở thẻ nổi cạnh node, bấm chỗ trống thì đóng. Khiên Final Test ở
 * cuối. Thiết kế đổi theo yêu cầu (GAP-63): bỏ danh sách bài, thông tin bài nằm trong thẻ.
 */
export function LessonPath({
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
  const theme = useTheme();
  const layout = lessonPathLayout(topic, width);
  const [cardH, setCardH] = useState(CARD_EST);

  const openPoint: PathPoint | null =
    open?.kind === 'final'
      ? layout.final
      : open?.kind === 'lesson'
        ? (layout.nodes[topic.lessons.findIndex((l) => l.lessonId === open.lessonId)] ?? null)
        : null;
  const pop = openPoint ? popoverLayout(openPoint, width, cardH) : null;
  const openLesson = open?.kind === 'lesson' ? topic.lessons.find((l) => l.lessonId === open.lessonId) : undefined;
  const showGuide = openLesson?.state === 'current';
  // Không mở thẻ thì Thỏ vẫn đứng cạnh bài hiện tại.
  const guide = showGuide && pop ? pop.guide : !open && layout.guide ? layout.guide : null;
  const height = Math.max(layout.height, pop ? pop.card.y + cardH + (showGuide && pop.guide.y > pop.card.y ? 112 : 8) : 0);

  return (
    <Pressable
      onPress={() => onOpen(null)}
      accessible={false}
      style={{ width, height }}
      testID={`roadmap-path-${topic.order}`}
    >
      <Svg width={width} height={layout.height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path d={layout.fullPath} stroke={theme.colors.bgDisabled} strokeWidth={10} strokeLinecap="round" fill="none" />
        {layout.donePath ? (
          <Path d={layout.donePath} stroke={theme.colors.successAccent} strokeWidth={10} strokeLinecap="round" fill="none" />
        ) : null}
      </Svg>
      {guide ? (
        <View style={[styles.abs, { left: guide.x, top: guide.y }]} pointerEvents="none">
          <Mascot pose="guide" width={76} />
        </View>
      ) : null}
      {topic.lessons.map((lesson, i) => {
        const p = layout.nodes[i]!;
        const isOpen = open?.kind === 'lesson' && open.lessonId === lesson.lessonId;
        return (
          <View key={lesson.lessonId} style={[styles.abs, styles.slot, { left: p.x - NODE_BOX / 2, top: p.y - NODE_BOX / 2 }]}>
            <LessonNodeView lesson={lesson} active={isOpen} onPress={() => onOpen(isOpen ? null : { kind: 'lesson', lessonId: lesson.lessonId })} />
            {lesson.state === 'done' ? (
              <View style={styles.stars} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <StarRating value={lesson.stars} max={5} size={12} />
              </View>
            ) : null}
          </View>
        );
      })}
      <FinalNode topic={topic} at={layout.final} active={open?.kind === 'final'} onPress={() => onOpen(open?.kind === 'final' ? null : { kind: 'final' })} />
      {pop && open ? (
        <View
          style={[styles.abs, styles.card, theme.elevation.md, { left: pop.card.x, top: pop.card.y, width: pop.card.width, backgroundColor: theme.colors.bgSurface }]}
          onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
          accessibilityViewIsModal={false}
          testID={`roadmap-card-${topic.order}`}
        >
          {openLesson ? (
            <LessonCard lesson={openLesson} onLearn={() => onLesson(openLesson.lessonId)} />
          ) : open.kind === 'final' ? (
            <FinalCard topic={topic} onStart={onFinalTest} />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

function nodeLabel(t: (k: string, o?: Record<string, unknown>) => string, lesson: LessonNode) {
  const ring = lesson.ring;
  const state =
    lesson.state === 'locked'
      ? t('roadmap.lesson.state.locked')
      : lesson.state === 'done'
        ? t('roadmap.lesson.state.done', { count: lesson.stars })
        : ring.kind === 'partial'
          ? t('roadmap.lesson.state.partial', { passed: ring.passed, total: ring.total })
          : t(`roadmap.lesson.state.${lesson.state}`);
  return t('roadmap.lesson.a11y', { order: lesson.order, title: lesson.title, state });
}

function LessonNodeView({ lesson, active, onPress }: { lesson: LessonNode; active: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = NODE_BOX / 2;
  const circ = 2 * Math.PI * RING_R;
  const ring = lesson.ring;
  const fill =
    lesson.state === 'locked'
      ? theme.colors.bgDisabled
      : lesson.state === 'done'
        ? theme.colors.successBg
        : lesson.state === 'current'
          ? theme.colors.bgPrimary
          : theme.colors.bgSurface;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={nodeLabel(t, lesson)}
      accessibilityState={{ expanded: active }}
      style={styles.nodeBox}
      testID={`roadmap-node-${lesson.lessonId}`}
    >
      <Svg width={NODE_BOX} height={NODE_BOX} style={StyleSheet.absoluteFill} pointerEvents="none">
        {ring.kind !== 'locked' ? (
          <Circle cx={c} cy={c} r={RING_R} stroke={theme.colors.bgDisabled} strokeWidth={RING_W} fill="none" />
        ) : null}
        {ring.kind === 'full' || ring.kind === 'partial' ? (
          <Circle
            cx={c}
            cy={c}
            r={RING_R}
            stroke={ring.kind === 'full' ? theme.colors.successAccent : theme.colors.bgPrimary}
            strokeWidth={RING_W}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={ring.kind === 'full' ? 0 : circ * (1 - ring.fraction)}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
      </Svg>
      <View
        style={[
          styles.node,
          { backgroundColor: fill },
          lesson.state === 'current' ? theme.elevation.primary : lesson.state === 'locked' ? null : theme.elevation.sm,
          active ? { borderWidth: 3, borderColor: theme.colors.bgPrimaryPress } : null,
        ]}
      >
        {lesson.state === 'done' ? (
          <UIIcon name="Check" size={28} color={theme.colors.successFg} />
        ) : lesson.state === 'locked' ? (
          <UIIcon name="Lock" size={24} color={theme.colors.textDisabled} />
        ) : (
          <Text style={[theme.typeScale.h2, { color: lesson.state === 'current' ? theme.colors.textOnPrimary : theme.colors.textLink }]}>{lesson.order}</Text>
        )}
      </View>
    </Pressable>
  );
}

function FinalNode({ topic, at, active, onPress }: { topic: TopicView; at: PathPoint; active: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const ft = topic.finalTest;
  return (
    <View style={[styles.abs, styles.finalSlot, { left: at.x - 61, top: at.y - NODE_BOX / 2 }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ expanded: active }}
        accessibilityLabel={t('roadmap.final.a11y', { state: t(`roadmap.final.state.${ft.state}`) })}
        style={styles.nodeBox}
        testID={`roadmap-final-${topic.order}`}
      >
        <View
          style={[
            styles.shield,
            ft.state === 'passed'
              ? { backgroundColor: theme.colors.successBg, borderWidth: 3, borderColor: theme.colors.successAccent }
              : ft.state === 'available'
                ? [{ backgroundColor: theme.colors.bgSurface, borderWidth: 3, borderColor: theme.colors.bgPrimary }, theme.elevation.sm]
                : { backgroundColor: theme.colors.bgDisabled },
            active ? { borderWidth: 3, borderColor: theme.colors.bgPrimaryPress } : null,
          ]}
        >
          <PelaIcon name={ft.state === 'passed' ? 'ShieldCheck' : ft.state === 'available' ? 'Exam' : 'Shield'} size={40} />
        </View>
      </Pressable>
      <View style={[styles.caption, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]} pointerEvents="none">
        <Text style={[theme.typeScale.captionBold, styles.center, { color: theme.colors.textPrimary }]}>
          {ft.state === 'passed'
            ? t('roadmap.final.captionPassed')
            : topic.lockReason === 'final_test_failed'
              ? t('roadmap.final.captionLocked')
              : t('roadmap.final.caption', { left: ft.attemptsLeft, total: ft.attemptsAllowed })}
        </Text>
      </View>
    </View>
  );
}

function LessonCard({ lesson, onLearn }: { lesson: LessonNode; onLearn: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const ring = lesson.ring;
  const status =
    lesson.state === 'locked'
      ? t('roadmap.card.locked')
      : lesson.state === 'done'
        ? t('roadmap.card.done')
        : ring.kind === 'partial'
          ? t('roadmap.card.partial', { passed: ring.passed, total: ring.total })
          : t('roadmap.card.notStarted');
  return (
    <View style={styles.gap6}>
      <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} numberOfLines={2}>
        {lesson.title}
      </Text>
      <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>
        {t('roadmap.card.meta', { order: lesson.order, count: lesson.newWords })}
      </Text>
      {lesson.state === 'done' ? <StarRating value={lesson.stars} max={5} size={16} /> : null}
      <Text style={[theme.typeScale.captionBold, { color: lesson.state === 'locked' ? theme.colors.textTertiary : theme.colors.textLink }]}>{status}</Text>
      {lesson.state === 'locked' ? null : (
        <Button
          size="sm"
          fullWidth
          variant={lesson.state === 'done' ? 'secondary' : 'primary'}
          label={t(lesson.state === 'done' ? 'roadmap.lesson.review' : lesson.resume ? 'roadmap.lesson.resume' : 'roadmap.lesson.start')}
          onPress={onLearn}
          testID={`roadmap-card-cta-${lesson.lessonId}`}
        />
      )}
    </View>
  );
}

function FinalCard({ topic, onStart }: { topic: TopicView; onStart: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const ft = topic.finalTest;
  const blockedByLessons = ft.state === 'locked' && topic.lockReason === null;
  return (
    <View style={styles.gap6}>
      <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>{t('roadmap.final.title')}</Text>
      <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>
        {ft.state === 'passed'
          ? t('roadmap.final.metaPassed', { count: ft.questionCount })
          : t('roadmap.final.meta', { count: ft.questionCount, left: ft.attemptsLeft, total: ft.attemptsAllowed })}
      </Text>
      {topic.unlock ? (
        <Text style={[theme.typeScale.captionBold, { color: theme.colors.starFg }]}>
          {t('roadmap.failed.progress', { earned: topic.unlock.earned, required: topic.unlock.required })}
        </Text>
      ) : null}
      {blockedByLessons || topic.lockReason === 'previous_topic' ? (
        <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]}>{t('roadmap.card.finalBlocked')}</Text>
      ) : null}
      {ft.state === 'available' ? <Button size="sm" fullWidth label={t('roadmap.card.startFinal')} onPress={onStart} testID={`roadmap-final-cta-${topic.order}`} /> : null}
      {topic.lockReason === 'final_test_failed' ? (
        <Button size="sm" fullWidth variant="secondary" label={t('roadmap.card.howUnlock')} onPress={onStart} testID={`roadmap-final-locked-${topic.order}`} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  gap6: { gap: 6 },
  slot: { width: NODE_BOX, height: NODE_BOX },
  finalSlot: { width: 122, alignItems: 'center', gap: 6 },
  nodeBox: { width: NODE_BOX, height: NODE_BOX, alignItems: 'center', justifyContent: 'center' },
  node: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  shield: { width: 76, height: 76, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  stars: { position: 'absolute', top: NODE_BOX - 4, left: 0, right: 0, alignItems: 'center' },
  caption: { minWidth: 122, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 13 },
  card: { padding: 12, borderRadius: 16, zIndex: 10 },
  center: { textAlign: 'center' },
});
