import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { PelaIcon } from '../icons';
import { joinSentences } from '../logic/joinSentences';

export type InlineAlertTone = 'warn' | 'info';

export interface InlineAlertProps {
  tone?: InlineAlertTone;
  message: string;
  /** Tiêu đề đậm phía trên `message` (vd. 33 "Giữ streak thế nào?"); chỉ dùng với tone info. */
  title?: string;
  /** Khung lớn (Figma 667:25313): bo 24, padding 16/14, icon 24, gap 12. */
  large?: boolean;
  /** Dòng phụ (vd. giờ mở khoá, lý do đình chỉ). */
  detail?: string;
  /** Nút nhỏ bên phải (vd. "Đăng nhập" ở 03 Register Error). */
  action?: React.ReactNode;
  /** Chỉ chữ thường (không đậm), không nền, viền, icon (lỗi ở các màn Auth theo yêu cầu, GAP-135). */
  plain?: boolean;
  testID?: string;
}

/**
 * Hộp thông báo trong màn (Figma 03/06 lỗi, 04 thông tin): bo 16, padding 12/14.
 * warn: nền warnBg, viền 2px borderError, chữ bodyStrong warnFg, icon Warning.
 * info: nền infoBg, chữ bodyBold textBrand, icon Info. Lỗi được đọc ngay khi hiện (live region).
 * plain: chỉ chữ thường cùng màu, không đậm (không nền, viền, icon).
 */
export function InlineAlert({ tone = 'warn', message, title, large = false, detail, action, plain = false, testID }: InlineAlertProps) {
  const theme = useTheme();
  const warn = tone === 'warn';
  const fg = warn ? theme.colors.warnFg : theme.colors.textBrand;
  return (
    <View
      testID={testID}
      accessible={!action}
      accessibilityRole={warn ? 'alert' : 'text'}
      accessibilityLiveRegion={warn ? 'assertive' : 'polite'}
      accessibilityLabel={joinSentences([title, message, detail])}
      style={
        plain
          ? styles.plain
          : [
              styles.box,
              large ? styles.boxLarge : null,
              { borderRadius: large ? theme.radii.card : theme.radii.xl },
              warn
                ? { backgroundColor: theme.colors.warnBg, borderWidth: 2, borderColor: theme.colors.borderError }
                : { backgroundColor: theme.colors.infoBg },
            ]
      }
    >
      {plain ? null : <PelaIcon name={warn ? 'Warning' : 'Info'} size={large ? 24 : 22} />}
      <View style={styles.texts}>
        {title ? <Text style={[theme.typeScale.bodyStrong, { color: fg }]}>{title}</Text> : null}
        <Text style={[plain ? theme.typeScale.body : warn ? theme.typeScale.bodyStrong : theme.typeScale.bodyBold, { color: fg }]}>{message}</Text>
        {detail ? <Text style={[theme.typeScale.caption, { color: fg }]}>{detail}</Text> : null}
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 14, paddingRight: 10, width: '100%' },
  boxLarge: { alignItems: 'flex-start', gap: 12, paddingVertical: 14, paddingLeft: 16, paddingRight: 16 },
  plain: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' },
  texts: { flex: 1, gap: 2 },
});
