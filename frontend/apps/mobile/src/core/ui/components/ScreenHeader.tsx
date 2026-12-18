import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { UIIcon } from '../icons';
import { IconButton } from './IconButton';

export interface ScreenHeaderProps {
  onBack: () => void;
  /** Nhãn nút quay lại (i18n). */
  backLabel: string;
  /** Tiêu đề cạnh nút quay lại (Figma 44c/44d: h2; 37: h1). */
  title?: string;
  titleSize?: 'h1' | 'h2';
  /** Phần bên phải hàng (vd. StatPill Sao, Streak ở 37). */
  trailing?: React.ReactNode;
  /** Nút quay lại thụt vào theo lề nội dung thay vì sát lề trái (Figma 37, 38). */
  inset?: boolean;
  testID?: string;
}

/**
 * Hàng đầu màn có nút quay lại (Figma 02/04/05: IconButton ghost 44, UIIcon ArrowLeft 20, sát lề trái).
 * Dùng khi màn đặt headerShown: false và tự vẽ header theo Figma.
 */
export function ScreenHeader({ onBack, backLabel, title, titleSize = 'h2', trailing, inset = false, testID }: ScreenHeaderProps) {
  const theme = useTheme();
  return (
    <View style={[styles.row, inset ? null : styles.flush]}>
      <IconButton
        testID={testID}
        variant="ghost"
        size="md"
        accessibilityLabel={backLabel}
        onPress={onBack}
        renderIcon={(color, size) => <UIIcon name="ArrowLeft" size={size} color={color} />}
      />
      {title ? (
        <Text
          style={[theme.typeScale[titleSize], styles.title, { color: theme.colors.textPrimary }]}
          accessibilityRole="header"
          // Tiêu đề h1 cạnh các StatPill (Figma 37) giữ một dòng, thu nhỏ nhẹ khi màn hẹp.
          numberOfLines={titleSize === 'h1' ? 1 : undefined}
          adjustsFontSizeToFit={titleSize === 'h1'}
          minimumFontScale={0.75}
        >
          {title}
        </Text>
      ) : null}
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: 6 },
  flush: { marginLeft: -12 },
  title: { flex: 1 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
});
