import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import { PelaIcon, UIIcon } from '../icons';

export interface StarRatingInputProps {
  /** 0 = chưa chọn. */
  value: number;
  max?: number;
  onChange: (value: number) => void;
  size?: number;
  disabled?: boolean;
  /** Nhãn a11y của từng sao, vd. "3 trên 5 sao". */
  starLabel: (value: number, max: number) => string;
  testID?: string;
}

/**
 * Chọn số sao đánh giá ứng dụng (Figma 49): 5 sao: đã chọn amber, chưa chọn chỉ viền ink-200, mỗi sao vùng chạm ≥ 44. Khác StarRating (chỉ hiển thị
 * Sao học do server tính), đây là ô nhập của người dùng.
 */
export function StarRatingInput({ value, max = 5, onChange, size = 40, disabled = false, starLabel, testID }: StarRatingInputProps) {
  const theme = useTheme();
  return (
    <View testID={testID} style={[styles.row, { gap: theme.spacing.sm }]} accessibilityRole="radiogroup">
      {Array.from({ length: max }, (_, i) => {
        const n = i + 1;
        return (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={starLabel(n, max)}
            accessibilityState={{ selected: n === value, disabled }}
            testID={testID ? `${testID}-${n}` : undefined}
            style={styles.star}
          >
            {n <= value ? <PelaIcon name="Star" size={size} /> : <UIIcon name="StarOutline" size={size} color={theme.colors.borderDefault} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  star: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
