import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../theme';

export interface WordChipProps {
  label: string;
  /** Đã được đặt vào chỗ trống: nền ink-100, chữ disabled (Figma 38c, WordChip Used). */
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  testID?: string;
}

/**
 * Thẻ từ để điền chỗ trống (Figma 38c): viên thuốc cao 48, nền trắng + bóng sm; đã đặt vào ô thì nền ink-100 và chữ
 * disabled; khoá thì nền disabled. Nội dung là dữ liệu bài (tiếng Anh), không đi qua i18n.
 */
export function WordChip({ label, selected = false, disabled = false, onPress, testID }: WordChipProps) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={[
        styles.chip,
        {
          backgroundColor: disabled ? theme.colors.bgDisabled : selected ? theme.componentColors.tabs.track : theme.colors.bgSurface,
        },
        !disabled && !selected ? theme.elevation.sm : null,
      ]}
    >
      <Text style={[theme.typeScale.bodyStrong, { color: disabled || selected ? theme.colors.textDisabled : theme.colors.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 48, paddingHorizontal: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
