import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../theme';
import { PelaIcon, UIIcon } from '../icons';

export interface TranscriptToggleProps {
  /** Nhãn (i18n): "Xem chi tiết đoạn hội thoại" khi đóng, "Ẩn đoạn hội thoại" khi mở. */
  label: string;
  open: boolean;
  onPress: () => void;
  testID?: string;
}

/**
 * Nút mở/ẩn lời thoại (Figma 584:14093): viên thuốc trắng + bóng xs, px 14 py 8, gap 6; biểu tượng Chat 20, nhãn
 * caption-bold màu liên kết, mũi tên xuống (đóng) hoặc lên (mở) 16. Vùng chạm ≥ 44 nhờ hitSlop.
 */
export function TranscriptToggle({ label, open, onPress, testID }: TranscriptToggleProps) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: open }}
      style={[styles.pill, theme.elevation.xs, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.full }]}
    >
      <PelaIcon name="Chat" size={20} />
      <Text style={[theme.typeScale.captionBold, styles.label, { color: theme.colors.textLink }]}>{label}</Text>
      <UIIcon name={open ? 'CaretUp' : 'CaretDown'} size={16} color={theme.colors.textLink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // flexShrink: cỡ chữ lớn thì nhãn xuống dòng thay vì đẩy nút kế bên ra ngoài màn.
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, alignSelf: 'flex-start', flexShrink: 1 },
  label: { flexShrink: 1 },
});
