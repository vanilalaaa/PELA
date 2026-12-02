import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../../core/ui/theme';

/**
 * Vòng tiến độ lộ trình (16 Home, "Progress ring" 92×92, dày 11% đường kính): nền blue-100, cung blue-500
 * bắt đầu từ đỉnh, số % ở giữa (h2). Giá trị do server tính.
 */
export function ProgressRing({ percent, size = 92, accessibilityLabel }: { percent: number; size?: number; accessibilityLabel: string }) {
  const theme = useTheme();
  const stroke = size * 0.11;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const p = Math.min(Math.max(percent, 0), 100) / 100;
  return (
    <View
      style={[styles.box, { width: size, height: size }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.tones.sky.bg} strokeWidth={stroke} fill="none" />
        {p > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={theme.colors.bgPrimary}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - p)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]}>{Math.round(p * 100)}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
