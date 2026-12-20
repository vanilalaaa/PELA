import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import { PelaIcon } from '../icons';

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
 * Chọn số sao đánh giá ứng dụng (Figma 49): 5 sao amber/xám, mỗi sao vùng chạm ≥ 44. Khác StarRating (chỉ hiển thị
 * Sao học do server tính), đây là ô nhập của người dùng.
 */
export function StarRatingInput({ value, max = 5, onChange, size = 36, disabled = false, starLabel, testID }: StarRatingInputProps) {
  const theme = useTheme();
  return (
    <View testID={testID} style={[styles.row, { gap: theme.spacing.xs }]} accessibilityRole="radiogroup">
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
            <PelaIcon name="Star" size={size} state={n <= value ? 'default' : 'inactive'} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  star: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
