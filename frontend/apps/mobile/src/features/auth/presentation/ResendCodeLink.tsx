import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../core/ui/theme';
import { resendLinkText, type ResendButton } from './authForms';

type Props = {
  /** `resendButton` của `useOtpViewModel`: khóa khi đang gửi hoặc đang đếm ngược. */
  button: ResendButton;
  secondsLeft: number;
  busy: boolean;
  onPress: () => void;
  testID?: string;
};

/**
 * Link "Gửi lại mã" dùng chung cho 44c và bước nhập mã của "Quên mật khẩu hiện tại?" ở Cài đặt: cùng nhãn ("Gửi lại mã sau 0:45"
 * khi đang chờ), cùng khóa và cùng trạng thái cho trình đọc màn hình, để sau 429 nút không còn bấm được mà không phản hồi.
 */
export function ResendCodeLink({ button, secondsLeft, busy, onPress, testID }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const text = resendLinkText(button, secondsLeft);
  const label = text.time ? t(text.key, { time: text.time }) : t(text.key);
  return (
    <Pressable
      onPress={onPress}
      disabled={button.disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: button.disabled, busy }}
      hitSlop={{ top: 11, bottom: 11 }}
      style={styles.link}
      testID={testID}
    >
      <Text style={[theme.typeScale.bodyStrong, { color: button.disabled ? theme.colors.textTertiary : theme.colors.textLink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ link: { alignSelf: 'flex-start' } });
