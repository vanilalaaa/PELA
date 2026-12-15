import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { bunnyFast, turtleSlow } from '../brand/brandSvgs';
import { useTheme } from '../theme';

export interface SpeedToggleProps {
  /** Các tốc độ chọn được, theo thứ tự hiển thị; mặc định 0.5x, 1x, 1.5x. */
  rates?: readonly number[];
  value: number;
  onChange: (rate: number) => void;
  disabled?: boolean;
  testID?: string;
}

const DEFAULT_RATES = [0.5, 1, 1.5] as const;

/**
 * Chọn tốc độ phát (Figma 482:6044): nền track bo tròn, mục đang chọn là viên trắng + bóng sm. Biểu tượng rùa cho
 * tốc độ chậm nhất, thỏ cho nhanh nhất. Viên chọn cao 40 + hitSlop (vùng chạm 44).
 */
export function SpeedToggle({ rates = DEFAULT_RATES, value, onChange, disabled = false, testID }: SpeedToggleProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View testID={testID} style={[styles.track, { backgroundColor: theme.componentColors.tabs.track }]} accessibilityRole="radiogroup">
      {rates.map((rate, i) => {
        const on = rate === value;
        const label = `${rate}x`;
        const icon = rates.length > 1 && i === 0 ? turtleSlow : rates.length > 1 && i === rates.length - 1 ? bunnyFast : null;
        return (
          <Pressable
            key={label}
            testID={testID ? `${testID}-${rate}` : undefined}
            onPress={() => onChange(rate)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={t('ui.speedToggle.option', { speed: label })}
            accessibilityState={{ selected: on, disabled }}
            hitSlop={{ top: 2, bottom: 2 }}
            style={[styles.option, on ? [{ backgroundColor: theme.colors.bgSurface }, theme.elevation.sm] : null]}
          >
            {icon ? <SvgXml xml={icon.xml} width={20} height={20} /> : null}
            <Text style={[theme.typeScale.buttonSm, { color: on ? theme.colors.textBrand : theme.colors.textTertiary }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Figma: khung cao 52, viên chọn cao 40 (đệm 4 ngang, 6 dọc); hitSlop 2 giữ vùng chạm 44.
  track: { flexDirection: 'row', gap: 4, paddingHorizontal: 4, paddingVertical: 6, borderRadius: 999, alignSelf: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 999 },
});
