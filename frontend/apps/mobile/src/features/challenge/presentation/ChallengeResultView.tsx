import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { confetti } from '../../../core/ui/brand/brandSvgs';
import { Button, InlineAlert, Mascot, Screen } from '../../../core/ui/components';
import { PelaIcon } from '../../../core/ui/icons';
import { formatDayMonth } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import type { ChallengeType } from '../application/types';

export interface ChallengeResultViewProps {
  type: ChallengeType;
  /** 'YYYY-MM-DD' của phiên. */
  date: string;
  /** null khi chưa có đáp án để tính tạm. */
  score: { correct: number; total: number } | null;
  /** null = chờ server chấm (BR-23). */
  stars: { earned: number; max: number } | null;
  streak: number | null;
  review: { word: string; meaning: string }[];
  online: boolean;
  onSyncNow: () => void;
  onDone: () => void;
}

/** 36b Kết quả Thử thách: Thỏ ăn mừng, chuỗi ngày, số câu đúng, sao, từ cần ôn; chờ đồng bộ khi chưa gửi được. */
export function ChallengeResultView({ type, date, score, stars, streak, review, online, onSyncNow, onDone }: ChallengeResultViewProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(y!, m! - 1, d);
  const weekdays = t('home.weekday', { returnObjects: true }) as string[];
  const dateLabel = t('home.date', { weekday: weekdays[day.getDay()] ?? '', date: formatDayMonth(day, i18n.language) });
  const pending = stars === null;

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
        contentStyle={styles.content}
        footer={<Button label={t('challenge.done.back')} size="lg" fullWidth onPress={onDone} testID="challenge-back" />}
        testID="challenge-result"
      >
        <View style={styles.hero}>
          <Mascot pose="celebrate" width={130} />
          <Text style={[theme.typeScale.h1, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
            {t(`challenge.result.title.${type}`)}
          </Text>
          <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textTertiary }]}>{dateLabel}</Text>
        </View>
        {pending ? (
          <InlineAlert
            tone="info"
            message={t(online ? 'challenge.result.queuedOnline' : 'challenge.result.queuedOffline')}
            action={online ? <Button size="sm" variant="ghost" label={t('challenge.result.send')} onPress={onSyncNow} testID="challenge-sync" /> : undefined}
            testID="challenge-queued"
          />
        ) : streak !== null ? (
          <View style={[styles.streak, { backgroundColor: theme.colors.streakBg, borderColor: theme.colors.streakFg }]}>
            <PelaIcon name="Streak" size={56} />
            <View style={styles.flex}>
              <Text style={[theme.typeScale.captionBold, styles.upper, { color: theme.tones.streak.fg }]}>{t('challenge.result.streakLabel')}</Text>
              <Text style={[theme.typeScale.numberLg, { color: theme.tones.streak.fg }]}>{t('challenge.result.days', { count: streak })}</Text>
              <Text style={[theme.typeScale.captionBold, { color: theme.tones.streak.fg }]}>{t('challenge.result.streakNote')}</Text>
            </View>
          </View>
        ) : null}
        <View style={styles.stats}>
          <Stat tone="mint" value={score ? `${score.correct}/${score.total}` : '—'} label={t(pending ? 'challenge.result.correctProvisional' : 'challenge.result.correct')} />
          <Stat tone="amber" value={stars ? `${stars.earned}/${stars.max}` : '—'} label={t(pending ? 'challenge.result.starsPending' : 'challenge.result.stars')} />
        </View>
        {review.length > 0 ? (
          <View style={[styles.review, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]} testID="challenge-review">
            <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('challenge.result.review', { count: review.length })}</Text>
            {review.map((w) => (
              <View key={w.word} style={styles.reviewRow}>
                <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>{w.word}</Text>
                <Text style={[theme.typeScale.body, styles.meaning, { color: theme.colors.textSecondary }]}>{w.meaning}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Screen>
    </View>
  );
}

function Stat({ tone, value, label }: { tone: 'mint' | 'amber'; value: string; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.tones[tone].bg }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[theme.typeScale.h1, { color: theme.tones[tone].fg }]}>{value}</Text>
      <Text style={[theme.typeScale.captionBold, styles.center, { color: theme.tones[tone].fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 14 },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  upper: { textTransform: 'uppercase' },
  confetti: { position: 'absolute', left: 0, right: 0, top: 60, height: 400 },
  hero: { alignItems: 'center', gap: 6 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 20, borderWidth: 2 },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2, padding: 16, borderRadius: 24 },
  review: { gap: 8, padding: 16, borderRadius: 20 },
  reviewRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  meaning: { flexShrink: 1 },
});
