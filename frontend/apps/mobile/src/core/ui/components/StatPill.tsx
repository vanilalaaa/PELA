import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { PelaIcon } from '../icons';
import { formatNumber } from '../logic/display';

export type StatPillKind = 'streak' | 'star' | 'counter';

export interface StatPillProps {
  kind: StatPillKind;
  /** Giá trị do server/use case trả về; component không tự tính (BR-23). */
  value: number;
  /** `counter`: chuỗi hiển thị thay cho `value` (vd. "5/12"). */
  text?: string;
  /** Nhãn phụ (vd. "ngày"). */
  label?: string;
  /** Không khung, không nền: chỉ icon + số (đổi thiết kế theo yêu cầu, GAP-75). */
  bare?: boolean;
  testID?: string;
}

/**
 * Chỉ số trên thanh trên cùng (Figma 481:5773): pill trắng cao 36, shadow-sm, pl 4 pr 12, gap 6;
 * icon 24 không nền (Streak = bé lửa, Star = sao amber) + số Baloo ExtraBold 16 màu tone. Số dùng dấu chấm.
 */
export function StatPill({ kind, value, text: textOverride, label, bare = false, testID }: StatPillProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const text = textOverride ?? formatNumber(value, i18n.language);
  const color = kind === 'streak' ? theme.tones.streak.fg : kind === 'counter' ? theme.colors.textPrimary : theme.colors.starFg;

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={t(`ui.statPill.${kind}`, { value: text })}
      style={bare ? styles.bare : [styles.pill, kind === 'counter' && styles.pillPlain, { borderRadius: theme.radii.full, backgroundColor: theme.colors.bgSurface }, theme.elevation.sm]}
    >
      {kind === 'counter' ? null : <PelaIcon name={kind === 'streak' ? 'Streak' : 'Star'} size={24} />}
      <Text style={[theme.typeScale.statValue, { color }]}>{text}</Text>
      {label ? <Text style={[theme.typeScale.micro, styles.label, { color: theme.colors.textTertiary }]}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Không đặt alignSelf: chip trần canh theo hàng chứa nó (thẳng hàng với ô streak cao 44).
  bare: { minHeight: 36, gap: 4, flexDirection: 'row', alignItems: 'center' },
  pill: { height: 36, paddingLeft: 4, paddingRight: 12, gap: 6, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  // Figma: Nunito Bold 12/16.
  // Bộ đếm không icon: đệm trái bằng đệm phải.
  pillPlain: { paddingLeft: 12 },
  label: { fontSize: 12, lineHeight: 16 },
});
