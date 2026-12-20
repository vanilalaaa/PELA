import React from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { UIIcon } from '../icons';
import { Chip } from './Chip';
import { usePressScale } from './usePressScale';

export type ModeCardTone = 'amber' | 'sky' | 'mint';

export interface ModeCardProps {
  tone: ModeCardTone;
  /** Icon 48 (PelaIcon). */
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  /** Dòng phụ thứ hai (vd. số thẻ đến hạn, ngày mở Weekly). */
  detail?: string;
  /** Chip nhấn mạnh cạnh tiêu đề (coral solid). */
  chip?: string;
  onPress: () => void;
  testID?: string;
}

/** Thẻ chọn cách luyện (Figma 35): nền tint bo 24, padding 18, icon 48, chữ tông 700, mũi tên phải. */
export function ModeCard({ tone, icon, title, subtitle, detail, chip, onPress, testID }: ModeCardProps) {
  const theme = useTheme();
  const press = usePressScale(theme.motion.pressScale.card);
  const color = theme.tones[tone].fg;
  return (
    <Animated.View style={press.scaleStyle}>
      <Pressable
        testID={testID}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={[title, chip, subtitle, detail].filter(Boolean).join(', ')}
        style={[styles.card, { borderRadius: theme.radii.card, backgroundColor: theme.componentColors.tint[tone] }]}
      >
        {icon}
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={[theme.typeScale.h3, styles.title, { color }]}>{title}</Text>
            {chip ? <Chip label={chip} tone="coral" appearance="solid" /> : null}
          </View>
          <Text style={[theme.typeScale.bodyBold, { color }]}>{subtitle}</Text>
          {detail ? <Text style={[theme.typeScale.captionBold, { color }]}>{detail}</Text> : null}
        </View>
        <UIIcon name="CaretRight" size={20} color={color} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 },
  body: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 },
  title: { flexShrink: 1 },
});
