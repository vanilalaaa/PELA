import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Card, Input, Mascot, PasswordField, Screen } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { EMAIL_MAX, PASSWORD_MAX } from '../../auth/presentation/authForms';
import { AccountAlertView, AccountOfflineNotice } from './AccountParts';
import { useChangeEmailViewModel } from './useAccountViewModels';

/**
 * 45 Đổi email + 45b Kiểm tra email (Figma 669:27783, 669:28765; UC-04 Profile.Edit.Email). Email mới chỉ có hiệu
 * lực sau khi xác minh qua link; email hiện tại vẫn dùng được trong lúc chờ. Gửi lại có đếm ngược do server quy định.
 */
export function ChangeEmailScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [sent, setSent] = useState(false);
  const vm = useChangeEmailViewModel(() => setSent(true));
  const toSettings = () => nav.popTo('Settings');
  const resendLabel = vm.resendSeconds > 0 ? t('account.email.resendIn', { count: vm.resendSeconds }) : t('account.email.resend');

  if (sent && vm.pending) {
    return (
      <Screen
        edges={['bottom']}
        contentStyle={styles.sent}
        footer={
          <View style={styles.footer}>
            <Button label={t('account.email.sentBack')} size="lg" fullWidth onPress={toSettings} testID="email-sent-back" />
            {vm.canManage ? (
              <Button
                label={resendLabel}
                size="lg"
                variant="secondary"
                fullWidth
                disabled={!vm.online || vm.busy || vm.resendSeconds > 0}
                onPress={() => void vm.resend()}
                testID="email-sent-resend"
              />
            ) : null}
          </View>
        }
      >
        <Mascot pose="verify" width={120} />
        <Text style={[theme.typeScale.h2, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('account.email.sentTitle')}
        </Text>
        <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>
          {t('account.email.sentBody')}
          <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>{vm.pending.pendingEmail}</Text>
          {t('account.email.sentBodyEnd')}
        </Text>
        <Text style={[theme.typeScale.caption, styles.center, { color: theme.colors.textTertiary }]}>{t('account.email.sentNote')}</Text>
        <AccountOfflineNotice online={vm.online} />
        <AccountAlertView alert={vm.alert} />
      </Screen>
    );
  }

  const field = (key?: string) => (key ? t(`account.error.${key}`) : undefined);
  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.content}
      footerWithKeyboard
      footer={
        <Button
          label={t('account.email.submit')}
          size="lg"
          fullWidth
          disabled={!vm.online}
          loading={vm.busy}
          onPress={vm.submit}
          testID="email-submit"
        />
      }
    >
      <AccountOfflineNotice online={vm.online} />
      <AccountAlertView alert={vm.alert} />
      {vm.pending && vm.canManage ? (
        <Card>
          <View style={{ gap: theme.spacing.sm }} testID="email-pending">
            <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>
              {t('account.email.pending', { email: vm.pending.pendingEmail })}
            </Text>
            <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{t('account.email.pendingBody')}</Text>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label={resendLabel}
                  size="sm"
                  variant="soft"
                  fullWidth
                  disabled={!vm.online || vm.busy || vm.resendSeconds > 0}
                  onPress={() => void vm.resend()}
                  testID="email-pending-resend"
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label={t('account.email.cancelChange')}
                  size="sm"
                  variant="ghost"
                  fullWidth
                  disabled={!vm.online || vm.busy}
                  onPress={() => void vm.cancelChange()}
                  testID="email-pending-cancel"
                />
              </View>
            </View>
          </View>
        </Card>
      ) : null}
      <View style={{ gap: 4 }}>
        <Text style={[theme.typeScale.captionBold, styles.upper, { color: theme.colors.textTertiary }]}>{t('account.email.current')}</Text>
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} testID="email-current">
          {vm.email}
        </Text>
      </View>
      <Controller
        control={vm.control}
        name="email"
        render={({ field: f, fieldState }) => (
          <Input
            ref={f.ref}
            label={t('account.email.newLabel')}
            placeholder={t('account.email.newPlaceholder')}
            value={f.value}
            onChangeText={(v) => {
              f.onChange(v);
              vm.clearFieldError();
            }}
            onBlur={f.onBlur}
            maxLength={EMAIL_MAX}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            returnKeyType="done"
            onSubmitEditing={vm.submit}
            renderLeftIcon={(c, s) => <UIIcon name="Mail" size={s} color={c} />}
            errorMessage={field(fieldState.error?.message ?? (vm.fieldError === 'emailTaken' || vm.fieldError === 'sameEmail' ? vm.fieldError : undefined))}
            testID="email-new"
          />
        )}
      />
      <Controller
        control={vm.control}
        name="password"
        render={({ field: f, fieldState }) => (
          <PasswordField
            ref={f.ref}
            label={t('account.email.passwordLabel')}
            placeholder={t('account.email.passwordPlaceholder')}
            value={f.value}
            onChangeText={(v) => {
              f.onChange(v);
              vm.clearFieldError();
            }}
            onBlur={f.onBlur}
            maxLength={PASSWORD_MAX}
            autoComplete="current-password"
            returnKeyType="done"
            onSubmitEditing={vm.submit}
            errorMessage={field(fieldState.error?.message ?? (vm.fieldError === 'wrongPassword' ? 'wrongPassword' : undefined))}
            testID="email-password"
          />
        )}
      />
      <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{t('account.email.note')}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14 },
  sent: { alignItems: 'center', gap: 14, paddingTop: 32 },
  center: { textAlign: 'center' },
  footer: { gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  upper: { textTransform: 'uppercase' },
});
