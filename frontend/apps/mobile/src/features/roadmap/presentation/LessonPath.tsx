import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { Mascot } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { LessonNode, TopicView } from '../application/roadmapUseCases';
import { lessonPathLayout, NODE_BOX } from './lessonPathLayout';

/**
 * Đường học zig-zag của một Topic (17 Roadmap, Figma 759:40175): node bài 64 (bài tiếp theo 84), khiên Final
 * Test 76 ở cuối, đường nối dày 10 — xanh lá tới bài tiếp theo, xám phần còn lại. Toạ độ theo Figma (khung
 * 350, bước 100); số node theo dữ liệu.
 */
export function LessonPath({
  topic,
  width,
  onLesson,
  onFinalTest,
}: {
  topic: TopicView;
  width: number;
  onLesson: (lessonId: string) => void;
  onFinalTest: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const layout = lessonPathLayout(topic, width);

  return (
    <View style={{ width, height: layout.height }} testID={`roadmap-path-${topic.order}`}>
      <Svg width={width} height={layout.height} style={StyleSheet.absoluteFill}>
        <Path d={layout.fullPath} stroke={theme.colors.bgDisabled} strokeWidth={10} strokeLinecap="round" fill="none" />
        {layout.donePath ? (
          <Path d={layout.donePath} stroke={theme.colors.successAccent} strokeWidth={10} strokeLinecap="round" fill="none" />
        ) : null}
      </Svg>
      {layout.guide ? (
        <View style={[styles.abs, { left: layout.guide.x, top: layout.guide.y }]} pointerEvents="none">
          <Mascot pose="guide" width={76} />
        </View>
      ) : null}
      {topic.lessons.map((lesson, i) => {
        const p = layout.nodes[i]!;
        return (
          <View key={lesson.lessonId} style={[styles.abs, styles.slot, { left: p.x - NODE_BOX / 2, top: p.y - NODE_BOX / 2 }]}>
            <LessonNodeView lesson={lesson} onPress={() => onLesson(lesson.lessonId)} />
          </View>
        );
      })}
      <View style={[styles.abs, styles.finalSlot, { left: layout.final.x - 61, top: layout.final.y - NODE_BOX / 2 }]}>
        <Pressable
          disabled={topic.finalTest.state !== 'available'}
          onPress={onFinalTest}
          accessibilityRole="button"
          accessibilityState={{ disabled: topic.finalTest.state !== 'available' }}
          accessibilityLabel={t('roadmap.final.a11y', { state: t(`roadmap.final.state.${topic.finalTest.state}`) })}
          style={styles.nodeBox}
          testID={`roadmap-final-${topic.order}`}
        >
          <View
            style={[
              styles.shield,
              topic.finalTest.state === 'passed'
                ? { backgroundColor: theme.colors.successBg, borderWidth: 3, borderColor: theme.colors.successAccent }
                : topic.finalTest.state === 'available'
                  ? [{ backgroundColor: theme.colors.bgSurface, borderWidth: 3, borderColor: theme.colors.bgPrimary }, theme.elevation.sm]
                  : { backgroundColor: theme.colors.bgDisabled },
            ]}
          >
            <PelaIcon name={topic.finalTest.state === 'passed' ? 'ShieldCheck' : topic.finalTest.state === 'available' ? 'Exam' : 'Shield'} size={40} />
          </View>
        </Pressable>
        <View style={[styles.caption, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
          <Text style={[theme.typeScale.captionBold, styles.center, { color: theme.colors.textPrimary }]}>
            {topic.finalTest.state === 'passed'
              ? t('roadmap.final.captionPassed')
              : topic.lockReason === 'final_test_failed'
                ? t('roadmap.final.captionLocked')
                : t('roadmap.final.caption', { left: topic.finalTest.attemptsLeft, total: topic.finalTest.attemptsAllowed })}
          </Text>
        </View>
      </View>
    </View>
  );
}

function LessonNodeView({ lesson, onPress }: { lesson: LessonNode; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const disabled = lesson.state === 'locked';
  const label = t('roadmap.lesson.a11y', { order: lesson.order, title: lesson.title, state: t(`roadmap.lesson.state.${lesson.state}`) });
  let body: React.ReactNode;
  if (lesson.state === 'current') {
    body = (
      <View style={[styles.current, theme.elevation.primary, { backgroundColor: theme.colors.bgPrimary }]}>
        <Text style={[theme.typeScale.display, { color: theme.colors.textOnPrimary }]}>{lesson.order}</Text>
      </View>
    );
  } else if (lesson.state === 'done') {
    body = (
      <View style={[styles.node, theme.elevation.sm, { backgroundColor: theme.colors.successBg, borderWidth: 3, borderColor: theme.colors.successAccent }]}>
        <UIIcon name="Check" size={28} color={theme.colors.successFg} />
      </View>
    );
  } else if (lesson.state === 'open') {
    body = (
      <View style={[styles.node, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderWidth: 3, borderColor: theme.colors.borderAccent }]}>
        <Text style={[theme.typeScale.h2, { color: theme.colors.textLink }]}>{lesson.order}</Text>
      </View>
    );
  } else {
    body = (
      <View style={[styles.node, { backgroundColor: theme.colors.bgDisabled }]}>
        <UIIcon name="Lock" size={24} color={theme.colors.textDisabled} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={styles.nodeBox}
      testID={`roadmap-node-${lesson.lessonId}`}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  slot: { width: NODE_BOX, height: NODE_BOX },
  finalSlot: { width: 122, alignItems: 'center', gap: 6, overflow: 'visible' },
  nodeBox: { width: NODE_BOX, height: NODE_BOX, alignItems: 'center', justifyContent: 'center' },
  node: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  current: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  shield: { width: 76, height: 76, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  caption: { minWidth: 122, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 13 },
  center: { textAlign: 'center' },
});
