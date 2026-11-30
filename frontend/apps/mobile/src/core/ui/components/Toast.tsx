import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PelaIcon } from '../icons';
import { useTheme } from '../theme';

export type ToastTone = 'success' | 'warn';

export interface ToastProps {
  /** null = ẩn. Đổi nội dung (hoặc `nonce`) thì hiện lại. */
  message: string | null;
  tone?: ToastTone;
  /** Tăng để hiện lại cùng một nội dung. */
  nonce?: number;
  onHide: () => void;
  /** Mặc định 2,5 giây. */
  durationMs?: number;
  testID?: string;
}

/**
 * Thông báo nổi ở đầu màn (Figma toast 667:27469, 667:26898): nền mint (đã lưu) hoặc coral (cảnh báo), icon
 * trái, tự ẩn. Trình đọc màn hình đọc nội dung khi hiện. Không chặn chạm vào màn phía dưới.
 */
export function Toast({ message, tone = 'success', nonce = 0, onHide, durationMs = 2500, testID }: ToastProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [opacity] = useState(() => new Animated.Value(0));
  const hideRef = useRef(onHide);
  useEffect(() => {
    hideRef.current = onHide;
  }, [onHide]);

  useEffect(() => {
    if (!message) return undefined;
    AccessibilityInfo.announceForAccessibility(message);
    Animated.timing(opacity, { toValue: 1, duration: theme.motion.duration.fast, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: theme.motion.duration.fast, useNativeDriver: true }).start(() => hideRef.current());
    }, durationMs);
    return () => clearTimeout(timer);
  }, [message, nonce, durationMs, opacity, theme.motion.duration.fast]);

  if (!message) return null;
  const c = tone === 'success' ? { bg: theme.colors.successBg, fg: theme.colors.successFg } : { bg: theme.colors.warnBg, fg: theme.colors.warnFg };
  return (
    <Animated.View
      pointerEvents="none"
      testID={testID}
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + theme.spacing.sm, opacity }]}
    >
      <View style={[styles.box, theme.elevation.sm, { backgroundColor: c.bg, borderRadius: theme.radii.xl }]}>
        <PelaIcon name={tone === 'success' ? 'Success' : 'Warning'} size={20} />
        <Text style={[theme.typeScale.bodyBold, styles.text, { color: c.fg }]}>{message}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 20, right: 20, zIndex: 10 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  text: { flex: 1 },
});
