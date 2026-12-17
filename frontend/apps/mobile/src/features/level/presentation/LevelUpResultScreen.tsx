import React, { useEffect } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Chip, Mascot, RankBadge, Screen } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { formatDateTime } from '../../../core/ui/logic/dateFormat';
import { toMainTab } from '../../../app/navigation/crossTab';
import type { RootStackParamList } from '../../../app/navigation/types';
import { ScoreThresholdBar } from '../../practice/presentation/TimedTestParts';
import { levelGap } from '../application/levelUseCases';
import { TIER } from './tier';
import { waitMessage } from './waitMessage';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 47d Kết quả lên cấp (Figma 669:29247; UC-25, E1, BR-28, FLOW-5). Đạt: cấp cũ → cấp mới; nhảy từ 2 cấp thì báo các
 * cấp ở giữa tính là đã hoàn thành. Trượt (bản mới): giữ cấp, thời điểm thi lại từ server. Không có sao (BR-10).
 */
export function LevelUpResultScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { result: r } = useRoute<RouteProp<RootStackParamList, 'LevelUpResult'>>().params;
  const toRoadmap = () => nav.popTo(...toMainTab({ screen: 'Roadmap' }));
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      toRoadmap();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tier = (l: typeof r.fromLevel) => t(`cefr.tier.${l}`);
  const chip = t('level.result.chip', { correct: r.correctCount, total: r.totalCount, score: r.score });

  return (
    <Screen contentStyle={styles.gap16} footer={<Button label={t('level.result.toRoadmap')} size="lg" fullWidth onPress={toRoadmap} testID="level-result-continue" />}>
      <View style={styles.hero}>
        <Mascot pose={r.passed ? 'celebrate' : 'comfort'} width={r.passed ? 132 : 110} />
        <Text style={[theme.typeScale.h1, styles.centerText, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {r.passed ? t('level.result.passedTitle', { tier: tier(r.targetLevel) }) : t('level.result.failedTitle')}
        </Text>
      </View>
      {r.passed ? (
        <>
          <View style={[styles.card, styles.compare, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
            <View style={styles.side}>
              <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('level.result.old')}</Text>
              <RankBadge tier={TIER[r.fromLevel]} width={44} />
              <Text style={[theme.typeScale.captionBold, styles.centerText, { color: theme.colors.textTertiary }]}>{tier(r.fromLevel)}</Text>
            </View>
            <UIIcon name="ArrowRight" size={22} color={theme.colors.bgPrimary} />
            <View style={styles.side}>
              <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textLink }]}>{t('level.result.new')}</Text>
              <RankBadge tier={TIER[r.newLevel]} width={44} />
              <Text style={[theme.typeScale.captionBold, styles.centerText, { color: theme.colors.textLink }]}>{tier(r.newLevel)}</Text>
            </View>
          </View>
          <Chip label={chip} tone="mint" style={styles.selfCenter} />
          <Text style={[theme.typeScale.body, styles.centerText, { color: theme.colors.textSecondary }]}>
            {levelGap(r.fromLevel, r.targetLevel) >= 2 ? t('level.result.passedBodyJump') : t('level.result.passedBody')}
          </Text>
        </>
      ) : (
        <>
          <Chip label={chip} tone="coral" style={styles.selfCenter} />
          <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
            <ScoreThresholdBar score={r.score} passPercent={r.passPercent} />
          </View>
          <Text style={[theme.typeScale.body, styles.centerText, { color: theme.colors.textSecondary }]}>
            {r.nextAttemptAt
              ? waitMessage(t, r.nextAttemptAt, 'level.result.failedBody', 'level.result.failedBodyHours', { tier: tier(r.fromLevel) }) ||
                t('level.result.failedBodyNoWait', { tier: tier(r.fromLevel) })
              : t('level.result.failedBodyNoWait', { tier: tier(r.fromLevel) })}
          </Text>
          {r.nextAttemptAt ? (
            <Text style={[theme.typeScale.caption, styles.centerText, { color: theme.colors.textTertiary }]}>
              {t('level.result.failedAt', { time: formatDateTime(r.nextAttemptAt, i18n.language) })}
            </Text>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap16: { gap: 16 },
  hero: { alignItems: 'center', gap: 8 },
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
  selfCenter: { alignSelf: 'center' },
  card: { padding: 16, borderRadius: 20 },
  compare: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  side: { alignItems: 'center', gap: 6, flex: 1 },
});
