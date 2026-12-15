import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { UIIcon } from '../icons';

export type PlayButtonSize = 96 | 84 | 56;
export type PlayButtonState = 'idle' | 'playing' | 'disabled';
/** Biểu tượng khi chưa phát: loa (38, 38c) hoặc tam giác phát (38d). */
export type PlayButtonGlyph = 'volume' | 'play';

// Figma 643:14021: biểu tượng 44 / 40 / 26 trong nút 96 / 84 / 56.
const GLYPH_SIZE: Record<PlayButtonSize, number> = { 96: 44, 84: 40, 56: 26 };

export interface PlayButtonProps {
  size?: PlayButtonSize;
  state?: PlayButtonState;
  glyph?: PlayButtonGlyph;
  onPress?: () => void;
  /** Nhãn đọc màn hình; mặc định theo trạng thái. */
  accessibilityLabel?: string;
  testID?: string;
}

/**
 * Nút phát âm thanh tròn (Figma 38, 38c, 38d): 96/84/56, nền primary + bóng primary. Đang phát đổi biểu tượng
 * sang tạm dừng và nền sang màu nhấn; vô hiệu hoá dùng màu disabled. Vùng chạm luôn ≥ 56.
 */
export function PlayButton({ size = 96, state = 'idle', glyph = 'volume', onPress, accessibilityLabel, testID }: PlayButtonProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const disabled = state === 'disabled';
  const icon = GLYPH_SIZE[size];
  const label = accessibilityLabel ?? t(state === 'playing' ? 'ui.playButton.pause' : 'ui.playButton.play');
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: state === 'playing' }}
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        disabled
          ? { backgroundColor: theme.colors.bgDisabled }
          : [{ backgroundColor: state === 'playing' ? theme.colors.bgPrimaryPress : theme.colors.bgPrimary }, theme.elevation.primary],
      ]}
    >
      <UIIcon
        name={state === 'playing' ? 'PauseCircle' : glyph === 'play' ? 'Play' : 'Volume'}
        size={icon}
        color={disabled ? theme.colors.textDisabled : theme.colors.textOnPrimary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({ base: { alignItems: 'center', justifyContent: 'center' } });
