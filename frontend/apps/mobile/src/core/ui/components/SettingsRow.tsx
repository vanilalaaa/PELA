import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { UIIcon } from '../icons';

export interface SettingsGroupProps {
  /** Nhãn nhóm (hiện chữ hoa, Figma 42: PELA/caption-bold, text-tertiary). */
  title?: string;
  children: React.ReactNode;
  testID?: string;
}

/** Nhóm hàng cài đặt (Figma #5 SettingsGroup): nhãn nhóm + card trắng bo 20, shadow-sm, đường kẻ giữa các hàng. */
export function SettingsGroup({ title, children, testID }: SettingsGroupProps) {
  const theme = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group} testID={testID}>
      {title ? (
        <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]} accessibilityRole="header">
          {title.toLocaleUpperCase('vi')}
        </Text>
      ) : null}
      <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]}>
        {rows.map((row, i) => (
          <View key={i} style={i > 0 ? [styles.divider, { borderTopColor: theme.colors.bgSurfaceAlt }] : null}>
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

export interface SettingsRowProps {
  label: string;
  /** Icon 24 bên trái (PelaIcon / UIIcon). */
  icon?: React.ReactNode;
  /** Giá trị phụ bên phải (PELA/caption, text-secondary). */
  value?: string | null;
  /** Hàng nguy hiểm (Xóa tài khoản): chữ coral, không có mũi tên. */
  danger?: boolean;
  /** Ẩn mũi tên (hàng hành động như Đăng xuất). */
  hideCaret?: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

/** Hàng cài đặt cao tối thiểu 56 (Figma #5 SettingsRow 578:11844): icon 24 + nhãn body-strong + giá trị + mũi tên 20. */
export function SettingsRow({ label, icon, value, danger = false, hideCaret = false, onPress, disabled = false, accessibilityHint, testID }: SettingsRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed ? { opacity: theme.motion.pressOpacity } : null]}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={[theme.typeScale.bodyStrong, styles.label, { color: danger ? theme.colors.warnFg : theme.colors.textPrimary }]}>{label}</Text>
      {value ? (
        <Text style={[theme.typeScale.caption, styles.value, { color: theme.colors.textSecondary }]} numberOfLines={2}>
          {value}
        </Text>
      ) : null}
      {danger || hideCaret ? null : <UIIcon name="CaretRight" size={20} color={theme.colors.textDisabled} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6, alignSelf: 'stretch' },
  card: { paddingHorizontal: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8 },
  icon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1 },
  value: { flexShrink: 1, maxWidth: '45%', textAlign: 'right' },
});
