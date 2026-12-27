import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Mascot, Screen, StarRating } from '../../../core/ui/components';
import { PelaIcon, UIIcon, type PelaIconName } from '../../../core/ui/icons';
import { confetti } from '../../../core/ui/brand/brandSvgs';
import { useTheme } from '../../../core/ui/theme';
import { toMainTab } from '../../../app/navigation/crossTab';
import type { RootStackParamList } from '../../../app/navigation/types';
import { useLessonResultViewModel } from './useLessonResultViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const KIND_ICON = {
  card: { pela: 'Flashcards' },
  mcq: { pela: 'Checklist' },
  listen_choose: { ui: 'Volume' },
  spelling: { pela: 'Drag' },
  fill_blank: { pela: 'TextField' },
} as const satisfies Record<string, { pela: PelaIconName } | { ui: 'Volume' }>;

/**
 * 24 Lesson Result (Figma 627:16225). Sao 0–5 của phiên + "+n sao vào tổng" (phần tăng, BR-36) từ server; chưa
 * đồng bộ thì hiện sao tạm tính (FLOW-2). Nút cuối quay về màn đã mở bài (FLOW-14).
 */
export function LessonResultScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const p = useRoute<RouteProp<RootStackParamList, 'LessonResult'>>().params;
  const vm = useLessonResultViewModel(p.sessionId);
  const stars = vm.server?.starsEarned ?? p.provisionalStars;
  const correct = vm.server?.correctCount ?? p.correct;
  const total = vm.server?.totalCount ?? p.total;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  const kinds = (Object.keys(KIND_ICON) as (keyof typeof KIND_ICON)[]).filter((k) => p.kinds[k] > 0);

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
            label={t('lesson.result.continue')}
            size="lg"
            fullWidth
            onPress={() => nav.popTo(...toMainTab({ screen: p.from === 'home' ? 'Home' : 'Roadmap' }))}
            testID="lesson-result-continue"
          />
        }
      >
        <View style={styles.hero}>
          <Mascot pose="celebrate" width={132} />
          <Text style={[theme.typeScale.h1, styles.centerText, { color: theme.colors.textPrimary }]} accessibilityRole="header">
            {t('lesson.result.title')}
          </Text>
          <Text style={[theme.typeScale.body, styles.centerText, { color: theme.colors.textTertiary }]}>{t('lesson.result.lessonName', { order: p.lessonOrder })}</Text>
          <View
            style={[styles.starPill, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}
            accessible
            accessibilityLabel={t(vm.server ? 'lesson.result.starsA11y' : 'lesson.result.starsProvisionalA11y', { count: stars, max: 5 })}
            testID="lesson-result-stars"
          >
            <StarRating value={stars} max={5} size={28} />
          </View>
          <Text style={[theme.typeScale.captionBold, styles.centerText, { color: vm.server ? theme.colors.starFg : theme.colors.textTertiary }]}>
            {vm.server ? t('lesson.result.added', { count: vm.server.starsAdded }) : t(vm.expired ? 'lesson.result.expired' : vm.rejected ? 'lesson.result.rejected' : 'lesson.result.provisional')}
          </Text>
        </View>
        <View style={styles.stats}>
          <View style={[styles.stat, { backgroundColor: theme.tones.mint.bg }]}>
            <Text style={[theme.typeScale.h1, { color: theme.tones.mint.fg }]}>{`${correct}/${total}`}</Text>
            <Text style={[theme.typeScale.captionBold, { color: theme.tones.mint.fg }]}>{t('lesson.result.correct')}</Text>
          </View>
          <View style={[styles.stat, { backgroundColor: theme.tones.sky.bg }]}>
            <Text style={[theme.typeScale.h1, { color: theme.tones.sky.fg }]}>{`${accuracy}%`}</Text>
            <Text style={[theme.typeScale.captionBold, { color: theme.tones.sky.fg, textAlign: 'center' }]} textBreakStrategy="simple">{t('lesson.result.accuracy')}</Text>
          </View>
        </View>
        <View style={[styles.kinds, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
          <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('lesson.result.kinds')}</Text>
          {kinds.map((k) => {
            const icon = KIND_ICON[k];
            return (
              <View key={k} style={styles.kindRow}>
                {'pela' in icon ? <PelaIcon name={icon.pela} size={24} /> : <UIIcon name={icon.ui} size={24} color={theme.colors.bgPrimary} />}
                <Text style={[theme.typeScale.bodyBold, styles.flex, { color: theme.colors.textPrimary }]}>{t(`lesson.result.kind.${k}`)}</Text>
                <View style={[styles.count, { backgroundColor: theme.colors.bgPrimarySubtle }]}>
                  <Text style={[theme.typeScale.captionBold, { color: theme.colors.textLink }]}>{`x${p.kinds[k]}`}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap14: { gap: 14 },
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
  confetti: { position: 'absolute', left: 0, right: 0, top: 60, height: 400 },
  hero: { alignItems: 'center', gap: 8 },
  starPill: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 14, borderRadius: 999 },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2, padding: 16, borderRadius: 24 },
  kinds: { paddingTop: 12, paddingBottom: 6, paddingHorizontal: 16, borderRadius: 20 },
  kindRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  count: { minHeight: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
});
