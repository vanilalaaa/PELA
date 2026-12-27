import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Modal, Pressable, StyleSheet, Text, View, findNodeHandle, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme';
import { Button } from './Button';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  /** Gọi khi bấm Huỷ, chạm nền mờ hoặc nút Back Android. */
  onCancel: () => void;
  /** Back Android / chạm nền: mặc định như nút huỷ; đặt riêng khi nút huỷ làm việc khác (vd. "Đồng bộ trước"). */
  onDismiss?: () => void;
  /** Hành động phá huỷ: vòng icon và nút xác nhận dùng màu cảnh báo (coral). */
  destructive?: boolean;
  /** Glyph trắng trong vòng tròn 60 (nhận màu và cỡ). */
  renderIcon?: (color: string, size: number) => React.ReactNode;
  /** Thay vòng icon bằng hình minh hoạ (vd. Thỏ PELA ở 50 Logout), không có nền tròn. */
  illustration?: React.ReactNode;
  /** Nội dung thêm giữa lời nhắn và hai nút (vd. ô chọn "Đăng xuất trên mọi thiết bị"). */
  children?: React.ReactNode;
  /** Đang chạy việc sau khi xác nhận: nút xác nhận hiện vòng tải, nút huỷ khóa, chạm nền và Back không đóng hộp. */
  busy?: boolean;
  testID?: string;
}

const ICON_BOX = 60;
/** Cỡ chữ hệ thống từ mức này thì xếp hai nút dọc để nhãn không bị cắt. */
/** Dưới độ rộng này (dp) hai nút LG cạnh nhau không đủ chỗ cho nhãn 2 từ. */
const NARROW_WIDTH = 340;
const STACK_FONT_SCALE = 1.2;
/**
 * Hai nút LG cạnh nhau có vừa nhãn không: ước lượng bề rộng chữ (Baloo 18, ~0.6 em/ký tự) + lề nút 2×28 so với
 * nửa hộp (hộp = min(màn − 2×16, 342) − lề 2×20 − khoảng 12). Không vừa thì xếp dọc.
 */
function labelsFit(screenW: number, fontScale: number, ...labels: string[]): boolean {
  const box = Math.min(screenW - 32, DIALOG_MAX_W) - 40;
  const half = (box - 12) / 2;
  return labels.every((l) => l.length * 18 * 0.6 * fontScale + 56 <= half);
}
const DIALOG_MAX_W = 342;

/**
 * Hộp xác nhận 2 nút ngang (Figma #8 ConfirmDialog 579:11971): card trắng bo radius/dialog 28 + shadow-lg,
 * vòng icon 60 (coral-500 nếu phá huỷ, blue-500 nếu thường), tiêu đề h2, nội dung body muted căn giữa,
 * hai nút LG chia đôi: Secondary (Huỷ) + Warn / Primary. Rộng tối đa 342.
 * Cỡ chữ hệ thống lớn (≥ 1.2) thì hai nút xếp dọc. Back Android đóng hộp; TalkBack/VoiceOver đọc tiêu đề khi mở.
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  onDismiss,
  destructive = false,
  renderIcon,
  illustration,
  children,
  busy = false,
  testID,
}: ConfirmDialogProps) {
  const theme = useTheme();
  const { fontScale, width } = useWindowDimensions();
  // Chữ lớn, màn hẹp (phóng to cỡ hiển thị) hoặc nhãn dài: hai nút cạnh nhau sẽ cắt chữ → xếp dọc.
  const stacked = fontScale >= STACK_FONT_SCALE || width < NARROW_WIDTH || !labelsFit(width, fontScale, confirmLabel, cancelLabel);
  const titleRef = useRef<React.ComponentRef<typeof Text>>(null);

  useEffect(() => {
    if (!visible) return undefined;
    // Đợi Modal gắn xong rồi mới chuyển tiêu điểm trợ năng vào tiêu đề.
    const timer = setTimeout(() => {
      const node = titleRef.current ? findNodeHandle(titleRef.current) : null;
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }, 300);
    return () => clearTimeout(timer);
  }, [visible]);

  const dismiss = busy ? () => undefined : (onDismiss ?? onCancel);
  const accent = destructive ? theme.colors.warnAccent : theme.colors.bgPrimary;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss} statusBarTranslucent>
      <View style={[styles.backdrop, { backgroundColor: theme.colors.scrim, padding: theme.spacing.screenGutter }]}>
        {/* Chạm nền mờ = Huỷ; ẩn với trình đọc màn hình (đã có nút Huỷ). */}
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessible={false} importantForAccessibility="no" />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={[
            styles.card,
            theme.elevation.lg,
            { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.dialog },
          ]}
        >
          {illustration ? (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {illustration}
            </View>
          ) : (
            <View style={[styles.icon, { backgroundColor: accent, borderRadius: theme.radii.full }]}>
              {renderIcon ? renderIcon(theme.colors.textOnPrimary, 28) : null}
            </View>
          )}
          <Text ref={titleRef} accessibilityRole="header" style={[theme.typeScale.h2, styles.center, { color: theme.colors.textPrimary }]}>
            {title}
          </Text>
          {message ? (
            <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{message}</Text>
          ) : null}
          {children ? <View style={styles.extra}>{children}</View> : null}
          <View style={[styles.actions, stacked && styles.actionsStacked]}>
            <View style={stacked ? undefined : styles.action}>
              <Button label={cancelLabel} variant="secondary" size="lg" fullWidth disabled={busy} onPress={onCancel} testID={testID ? `${testID}-cancel` : undefined} />
            </View>
            <View style={stacked ? undefined : styles.action}>
              <Button
                label={confirmLabel}
                variant={destructive ? 'warn' : 'primary'}
                size="lg"
                fullWidth
                loading={busy}
                onPress={onConfirm}
                testID={testID ? `${testID}-confirm` : undefined}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { width: '100%', maxWidth: DIALOG_MAX_W, alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 20 },
  icon: { width: ICON_BOX, height: ICON_BOX, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  extra: { alignSelf: 'stretch' },
  actions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  // Xếp dọc: nút xác nhận ở trên, Huỷ ở dưới.
  actionsStacked: { flexDirection: 'column-reverse' },
  action: { flex: 1 },
});
