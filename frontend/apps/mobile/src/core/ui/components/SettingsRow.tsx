import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { UIIcon } from '../icons';
import { Switch } from './Switch';

export interface SettingsGroupProps {
  /** Nhãn nhóm (hiện chữ hoa, Figma 42: PELA/caption-bold, text-tertiary). */
  title?: string;
  children: React.ReactNode;
  /** Đường kẻ mảnh giữa các hàng. Figma 42 và 42b không có; chỉ bật cho danh sách chọn cần phân tách. */
  dividers?: boolean;
  /** Padding ngang của card: 12 ở Figma 42, 14 ở 42b. */
  inset?: number;
  testID?: string;
}

/** Nhóm hàng cài đặt (Figma #5 SettingsGroup): nhãn nhóm + card trắng bo 20, shadow-sm. */
export function SettingsGroup({ title, children, dividers = false, inset = 12, testID }: SettingsGroupProps) {
  const theme = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group} testID={testID}>
      {title ? (
        <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]} accessibilityRole="header">
          {title.toLocaleUpperCase('vi')}
        </Text>
      ) : null}
      <View style={[{ paddingHorizontal: inset }, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]}>
        {rows.map((row, i) => (
          <View key={i} style={dividers && i > 0 ? [styles.divider, { borderTopColor: theme.colors.bgSurfaceAlt }] : null}>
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
  /** Hàng phụ nằm trong thẻ công tắc (Figma ActionSheetItem 579:11865): cao 48, padding ngang 12. */
  compact?: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

/** Hàng cài đặt cao tối thiểu 56 (Figma #5 SettingsRow 578:11844): icon 24 + nhãn body-strong + giá trị + mũi tên 20. */
export function SettingsRow({ label, icon, value, danger = false, hideCaret = false, compact = false, onPress, disabled = false, accessibilityHint, testID }: SettingsRowProps) {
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
      style={({ pressed }) => [styles.row, compact ? styles.compact : null, pressed ? { opacity: theme.motion.pressOpacity } : null]}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={[theme.typeScale.bodyStrong, styles.label, { color: danger ? theme.colors.warnFg : theme.colors.textPrimary }]}>{label}</Text>
      {value ? (
        <Text style={[theme.typeScale.caption, styles.value, { color: theme.colors.textSecondary }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {danger || hideCaret ? null : <UIIcon name="CaretRight" size={20} color={theme.colors.textDisabled} />}
    </Pressable>
  );
}

export interface SettingsSwitchRowProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Icon 24 bên trái (PelaIcon / UIIcon). */
  icon?: React.ReactNode;
  /** Dòng phụ dưới nhãn (caption, text-secondary). */
  description?: string;
  disabled?: boolean;
  testID?: string;
}

/** Hàng bật/tắt (Figma 42b): nhãn bên trái, Switch bên phải; cả hàng chạm được. */
export function SettingsSwitchRow({ label, value, onChange, icon, description, disabled = false, testID }: SettingsSwitchRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      testID={testID}
      style={({ pressed }) => [styles.row, styles.switchRow, disabled ? styles.dim : null, pressed ? { opacity: theme.motion.pressOpacity } : null]}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <View style={styles.label}>
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>{label}</Text>
        {description ? <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{description}</Text> : null}
      </View>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Switch value={value} disabled={disabled} accessibilityLabel={label} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dim: { opacity: 0.5 },
  group: { gap: 6, alignSelf: 'stretch' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8 },
  compact: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 0 },
  // Figma SwitchRow (578:11929): gap 12, padding 10/16, cao tối thiểu 56.
  switchRow: { gap: 12, paddingVertical: 10 },
  icon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  // Nhãn co lại nhường chỗ cho giá trị phụ (basis auto), không để giá trị bị bóp xuống một từ mỗi dòng.
  label: { flexGrow: 1, flexShrink: 1 },
  value: { flexShrink: 0, maxWidth: 160, textAlign: 'right' },
});
