import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

export interface TonePillProps {
  label: string;
  /** Nền tint của tông (vd. streak-bg). */
  backgroundColor: string;
  /** Màu chữ và icon của tông (vd. streak-ink). */
  color: string;
  /** Icon 16 bên trái; nhận màu chữ để vẽ đơn sắc. */
  renderIcon?: (color: string) => React.ReactNode;
  testID?: string;
}

/** Nhãn tint cao 28 bo 14 (Figma 667:25255, "Kỷ lục: 14 ngày" ở màn 33): px 12, gap 6, Nunito Bold 13. Chỉ hiển thị, không bấm. */
export function TonePill({ label, backgroundColor, color, renderIcon, testID }: TonePillProps) {
  const theme = useTheme();
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={[styles.pill, { backgroundColor }]}>
      {renderIcon ? renderIcon(color) : null}
      <Text style={[theme.typeScale.captionBold, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { height: 28, borderRadius: 14, paddingHorizontal: 12, gap: 6, flexDirection: 'row', alignItems: 'center', alignSelf: 'center' },
});
