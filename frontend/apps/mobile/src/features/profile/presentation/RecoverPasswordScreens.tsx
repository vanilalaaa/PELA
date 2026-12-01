import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Button,
  Chip,
  ConfirmDialog,
  InlineAlert,
  OtpInput,
  PasswordField,
  PasswordStrength,
  Screen,
  ScreenHeader,
  type OtpInputHandle,
} from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { maskEmail } from '../../../core/ui/logic/maskEmail';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { AuthAlert } from '../../auth/presentation/AuthAlert';
import { OfflineNotice } from '../../auth/presentation/OfflineNotice';
import { PASSWORD_MAX, resetDeadline } from '../../auth/presentation/authForms';
import { useOtpViewModel } from '../../auth/presentation/useOtpViewModel';
import { useResetPasswordViewModel } from '../../auth/presentation/useResetPasswordViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Quên mật khẩu hiện tại, bước nhập mã (từ 44). Dùng lại ViewModel của 44c; mã gửi về email đang đăng nhập.
 * ← về 44 (giữ bước 1).
 */
export function RecoverPasswordOtpScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'RecoverPasswordOtp'>>();
  const otpRef = useRef<OtpInputHandle>(null);
  const vm = useOtpViewModel(params.email, (ticket) =>
    nav.navigate('RecoverPasswordReset', {
      resetToken: ticket.resetToken,
      email: params.email,
      expiresAt: resetDeadline(Date.now(), ticket.expiresInSec),
    }),
  );
  return (
    <Screen
      contentStyle={{ gap: 14 }}
      footerWithKeyboard
      footer={
        <Button label={t('auth.otp.submit')} size="lg" fullWidth disabled={!vm.canSubmit} loading={vm.verifying} onPress={() => void vm.verify()} testID="recover-otp-submit" />
      }
    >
      <ScreenHeader backLabel={t('auth.back')} title={t('auth.otp.title')} onBack={() => nav.goBack()} testID="recover-otp-back" />
      <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>
        {t('auth.otp.sentTo')}
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>{maskEmail(params.email)}</Text>
        {t('auth.otp.sentToEnd')}
      </Text>
      <OfflineNotice />
      <OtpInput ref={otpRef} value={vm.code} onChange={vm.change} onComplete={(code) => void vm.verify(code)} status={vm.status} autoFocus testID="recover-otp-input" />
      {vm.alert ? <AuthAlert alert={vm.alert} /> : null}
      {vm.resent ? <InlineAlert tone="info" message={t('auth.otp.resent')} testID="recover-otp-resent" /> : null}
      <Pressable
        onPress={() => void vm.resend(() => otpRef.current?.focus())}
        disabled={vm.resending}
        accessibilityRole="button"
        accessibilityState={{ disabled: vm.resending, busy: vm.resending }}
        hitSlop={{ top: 11, bottom: 11 }}
        style={styles.link}
        testID="recover-otp-resend"
      >
        <Text style={[theme.typeScale.bodyStrong, { color: vm.resending ? theme.colors.textTertiary : theme.colors.textLink }]}>
          {vm.resending ? t('auth.otp.resending') : t('auth.otp.resend')}
        </Text>
      </Pressable>
    </Screen>
  );
}

/**
 * Quên mật khẩu hiện tại, bước đặt mật khẩu mới. Xong thì về Cài đặt kèm thông báo, không đăng xuất. ← hỏi
 * hủy rồi về 44; phiên hết hạn thì nút "Gửi lại mã" về 44.
 */
export function RecoverPasswordResetScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'RecoverPasswordReset'>>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const allowed = useRef(false);
  const leave = (go: () => void) => {
    allowed.current = true;
    go();
  };
  const vm = useResetPasswordViewModel(params.resetToken, params.expiresAt, () =>
    leave(() => nav.popTo('Settings', { notice: 'passwordChanged' })),
  );
  useEffect(
    () =>
      nav.addListener('beforeRemove', (e) => {
        if (allowed.current) return;
        e.preventDefault();
        setConfirmOpen(true);
      }),
    [nav, allowed],
  );
  const msg = (client?: string, server?: string) => {
    const key = client ?? server;
    return key ? t(`auth.validation.${key}`) : undefined;
  };
  return (
    <Screen
      contentStyle={{ gap: 14 }}
      footer={
        <Button label={t('auth.reset.submit')} size="lg" fullWidth disabled={vm.expired} loading={vm.submitting} onPress={() => void vm.submit()} testID="recover-reset-submit" />
      }
    >
      <ScreenHeader backLabel={t('auth.back')} title={t('auth.reset.title')} onBack={() => setConfirmOpen(true)} testID="recover-reset-back" />
      <Chip
        label={t('auth.reset.verified', { email: maskEmail(params.email) })}
        tone="mint"
        size="md"
        renderIcon={() => <PelaIcon name="Success" size={16} />}
      />
      <OfflineNotice />
      {vm.alert ? <AuthAlert alert={vm.alert} onResendCode={() => leave(() => nav.popTo('ChangePassword'))} /> : null}
      <View style={{ gap: theme.spacing.sm }}>
        <Controller
          control={vm.control}
          name="password"
          render={({ field, fieldState }) => (
            <PasswordField
              ref={field.ref}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => vm.focusField('confirmPassword')}
              testID="recover-reset-password"
              label={t('auth.reset.newPassword')}
              placeholder={t('auth.reset.newPasswordPlaceholder')}
              value={field.value}
              onChangeText={(v) => {
                field.onChange(v);
                vm.clearServerError('password');
              }}
              onBlur={field.onBlur}
              disabled={vm.expired}
              maxLength={PASSWORD_MAX}
              autoComplete="new-password"
              textContentType="newPassword"
              errorMessage={msg(fieldState.error?.message, vm.serverFieldErrors.password)}
            />
          )}
        />
        <PasswordStrength password={vm.watchPassword} />
      </View>
      <Controller
        control={vm.control}
        name="confirmPassword"
        render={({ field, fieldState }) => (
          <PasswordField
            ref={field.ref}
            returnKeyType="done"
            onSubmitEditing={() => void vm.submit()}
            testID="recover-reset-confirm"
            label={t('auth.reset.confirm')}
            placeholder={t('auth.reset.confirmPlaceholder')}
            value={field.value}
            onChangeText={(v) => {
              field.onChange(v);
              vm.clearServerError('confirmPassword');
            }}
            onBlur={field.onBlur}
            disabled={vm.expired}
            maxLength={PASSWORD_MAX}
            autoComplete="new-password"
            textContentType="newPassword"
            errorMessage={msg(fieldState.error?.message, vm.serverFieldErrors.confirmPassword)}
          />
        )}
      />
      <ConfirmDialog
        visible={confirmOpen}
        destructive
        title={t('auth.reset.cancelTitle')}
        message={t('auth.reset.cancelMessage')}
        cancelLabel={t('auth.reset.cancelKeep')}
        confirmLabel={t('auth.reset.cancelConfirm')}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          leave(() => nav.popTo('ChangePassword'));
        }}
        renderIcon={(color, size) => <UIIcon name="Close" size={size} color={color} />}
        testID="recover-reset-cancel-dialog"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ link: { alignSelf: 'flex-start' } });
