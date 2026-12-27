import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { UIIcon } from '../icons';

export interface StreakRestoreCardProps {
  title: string;
  subtitle: string;
  /** Số lượt còn / tổng lượt trong tháng: chấm đặc = còn, chấm rỗng = đã dùng. */
  remaining: number;
  total: number;
  testID?: string;
}

/** StreakRestoreCard (Figma 584:13874; màn 33d): nền info-bg bo 20, icon khôi phục, tiêu đề, các chấm lượt, dòng phụ. */
export function StreakRestoreCard({ title, subtitle, remaining, total, testID }: StreakRestoreCardProps) {
  const theme = useTheme();
  const fg = theme.colors.infoFg;
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.infoBg, borderRadius: theme.radii.answer }]} accessible accessibilityLabel={`${title}. ${subtitle}`} testID={testID}>
      <View style={styles.top}>
        <UIIcon name="Restart" size={20} color={fg} />
        <Text style={[theme.typeScale.bodyStrong, styles.title, { color: fg }]}>{title}</Text>
        <View style={styles.dots}>
          {Array.from({ length: total }, (_, i) => (
            <View
              key={i}
              style={[styles.dot, { borderRadius: theme.radii.full, borderColor: fg }, i < remaining ? { backgroundColor: fg } : { borderWidth: 1.5 }]}
            />
          ))}
        </View>
      </View>
      <Text style={[theme.typeScale.caption, styles.sub, { color: fg }]}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', gap: 4, paddingHorizontal: 16, paddingVertical: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 12, height: 12 },
  sub: { paddingLeft: 28 },
});
