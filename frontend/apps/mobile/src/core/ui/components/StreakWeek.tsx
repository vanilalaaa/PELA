import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { PelaIcon, UIIcon } from '../icons';

/** done: đã học · today: hôm nay chưa học (chuỗi đã đứt/chưa có) · pending: hôm nay chưa học, chuỗi còn · missed: lỡ · restored: đã khôi phục · future: chưa tới. */
export type StreakDayState = 'done' | 'today' | 'pending' | 'missed' | 'restored' | 'future';

export interface StreakDayProps {
  label: string;
  state: StreakDayState;
  /** Nhãn trợ năng của cả ô, vd. "T2, đã học". */
  accessibilityLabel?: string;
  testID?: string;
}

const SIZE = 38;

/**
 * StreakDay (Figma 584:13724): ô tròn 38 + nhãn thứ. Done streak-500 + dấu tích trắng (Figma: lửa trắng, app chưa có glyph
 * đó) · Today streak-bg + viền streak-500 + bé lửa · Missed warn-bg + X · Future viền đứt · Pending trắng + viền streak-500
 * · Restored (tự dựng) streak-bg + viền đứt streak-500 + mũi tên khôi phục.
 */
export function StreakDay({ label, state, accessibilityLabel, testID }: StreakDayProps) {
  const theme = useTheme();
  const streak = theme.tones.streak;
  const circle = {
    done: { backgroundColor: streak.accent },
    today: { backgroundColor: streak.bg, borderWidth: 2, borderColor: streak.accent },
    pending: { backgroundColor: theme.colors.bgSurface, borderWidth: 2, borderColor: streak.accent },
    missed: { backgroundColor: theme.colors.warnBg, borderWidth: 2, borderColor: theme.colors.warnAccent },
    restored: { backgroundColor: streak.bg, borderWidth: 2, borderColor: streak.accent, borderStyle: 'dashed' as const },
    future: { borderWidth: 2, borderColor: theme.colors.borderDefault, borderStyle: 'dashed' as const },
  }[state];
  const highlight = state === 'today' || state === 'pending';
  return (
    <View style={styles.day} accessible accessibilityLabel={accessibilityLabel ?? label} testID={testID}>
      <View style={[styles.circle, { borderRadius: theme.radii.full }, circle]}>
        {state === 'done' ? <UIIcon name="Check" size={20} color={theme.colors.textOnPrimary} /> : null}
        {state === 'today' ? <PelaIcon name="Streak" size={20} /> : null}
        {state === 'missed' ? <UIIcon name="Close" size={16} color={theme.colors.warnAccent} /> : null}
        {state === 'restored' ? <UIIcon name="Restart" size={18} color={streak.accent} /> : null}
      </View>
      <Text style={[theme.typeScale.captionBold, { color: highlight ? streak.fg : theme.colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

export interface StreakWeekProps {
  title: string;
  days: { label: string; state: StreakDayState; accessibilityLabel?: string }[];
  testID?: string;
}

/** StreakWeek (Figma 584:13725): thẻ trắng bo 24, nhãn "TUẦN NÀY" và 7 ô T2 → CN dàn đều. */
export function StreakWeek({ title, days, testID }: StreakWeekProps) {
  const theme = useTheme();
  return (
    <View style={[styles.card, theme.elevation.xs, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.card }]} testID={testID}>
      <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textSecondary }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.days}>
        {days.map((d, i) => (
          <StreakDay key={i} label={d.label} state={d.state} accessibilityLabel={d.accessibilityLabel} testID={testID ? `${testID}-day-${i}` : undefined} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', gap: 10, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 16 },
  days: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  day: { width: SIZE, alignItems: 'center', gap: 6 },
  circle: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
});
