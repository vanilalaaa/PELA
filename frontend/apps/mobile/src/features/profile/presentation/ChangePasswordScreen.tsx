import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Chip, PasswordField, PasswordStrength, Screen } from '../../../core/ui/components';
import { PelaIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { PASSWORD_MAX } from '../../auth/presentation/authForms';
import { AccountAlertView, AccountOfflineNotice } from './AccountParts';
import { useChangePasswordViewModel } from './useAccountViewModels';

/**
 * 44 Đổi mật khẩu (Figma 669:27729; UC-04 Profile.Edit.Password). Hai bước trên một màn: xác nhận mật khẩu hiện
 * tại, rồi đặt mật khẩu mới. "Quên mật khẩu hiện tại?" gửi mã về email đang đăng nhập (không đăng xuất).
 */
export function ChangePasswordScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const vm = useChangePasswordViewModel(
    () => nav.popTo('Settings', { notice: 'passwordChanged' }),
    (email, notice) => nav.navigate('RecoverPasswordOtp', notice ? { email, notice } : { email }),
  );
  const step1 = vm.step === 1;
  const field = (key?: string) => (key ? t(`account.error.${key}`) : undefined);

  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.content}
      footerWithKeyboard
      footer={
        <Button
          label={step1 ? t('account.password.verify') : t('account.password.submit')}
          size="lg"
          fullWidth
          disabled={!vm.online}
          loading={vm.busy}
          onPress={step1 ? vm.verify : vm.submit}
          testID="password-submit"
        />
      }
    >
      <AccountOfflineNotice online={vm.online} />
      <AccountAlertView alert={vm.alert} />
      {step1 ? (
        <>
          <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('account.password.intro')}</Text>
          <Controller
            control={vm.control1}
            name="currentPassword"
            render={({ field: f, fieldState }) => (
              <PasswordField
                ref={f.ref}
                label={t('account.password.currentLabel')}
                placeholder={t('account.password.currentPlaceholder')}
                value={f.value}
                onChangeText={(v) => {
                  f.onChange(v);
                  vm.clearFieldError();
                }}
                onBlur={f.onBlur}
                maxLength={PASSWORD_MAX}
                autoComplete="current-password"
                returnKeyType="done"
                onSubmitEditing={vm.verify}
                errorMessage={field(fieldState.error?.message ?? vm.fieldError ?? undefined)}
                testID="password-current"
              />
            )}
          />
          <Pressable
            onPress={vm.forgot}
            disabled={!vm.online || vm.busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: !vm.online || vm.busy }}
            hitSlop={{ top: 11, bottom: 11 }}
            style={styles.link}
            testID="password-forgot"
          >
            <Text style={[theme.typeScale.bodyStrong, { color: vm.online ? theme.colors.textLink : theme.colors.textTertiary }]}>
              {t('account.password.forgot')}
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <Chip
            label={t('account.password.verified')}
            tone="mint"
            size="md"
            renderIcon={() => <PelaIcon name="Success" size={16} />}
            testID="password-verified"
          />
          <View style={{ gap: theme.spacing.sm }}>
            <Controller
              control={vm.control2}
              name="password"
              render={({ field: f, fieldState }) => (
                <PasswordField
                  ref={f.ref}
                  label={t('account.password.newLabel')}
                  placeholder={t('account.password.newPlaceholder')}
                  value={f.value}
                  onChangeText={(v) => {
                    f.onChange(v);
                    vm.clearFieldError();
                  }}
                  onBlur={f.onBlur}
                  maxLength={PASSWORD_MAX}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={vm.focusConfirm}
                  errorMessage={field(fieldState.error?.message ?? vm.fieldError ?? undefined)}
                  testID="password-new"
                />
              )}
            />
            <PasswordStrength password={vm.newPassword} />
          </View>
          <Controller
            control={vm.control2}
            name="confirmPassword"
            render={({ field: f, fieldState }) => (
              <PasswordField
                ref={f.ref}
                label={t('account.password.confirmLabel')}
                placeholder={t('account.password.confirmPlaceholder')}
                value={f.value}
                onChangeText={f.onChange}
                onBlur={f.onBlur}
                maxLength={PASSWORD_MAX}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="done"
                onSubmitEditing={vm.submit}
                errorMessage={field(fieldState.error?.message)}
                testID="password-confirm"
              />
            )}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14 },
  link: { alignSelf: 'flex-start' },
});
