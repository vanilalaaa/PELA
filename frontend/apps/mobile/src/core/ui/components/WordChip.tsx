import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../theme';

export interface WordChipProps {
  label: string;
  /** Đã được điền vào chỗ trống. */
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  testID?: string;
}

/**
 * Thẻ từ để điền chỗ trống (Figma 38c): viên thuốc cao 48, nền trắng + bóng sm; đang chọn viền primary và nền
 * primary subtle; khoá thì mờ. Nội dung là dữ liệu bài (tiếng Anh), không đi qua i18n.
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
          backgroundColor: disabled ? theme.colors.bgDisabled : selected ? theme.colors.bgPrimarySubtle : theme.colors.bgSurface,
          borderColor: selected ? theme.colors.bgPrimary : 'transparent',
        },
        !disabled && !selected ? theme.elevation.sm : null,
      ]}
    >
      <Text style={[theme.typeScale.bodyStrong, { color: disabled ? theme.colors.textDisabled : selected ? theme.colors.textBrand : theme.colors.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 48, paddingHorizontal: 20, borderRadius: 999, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
