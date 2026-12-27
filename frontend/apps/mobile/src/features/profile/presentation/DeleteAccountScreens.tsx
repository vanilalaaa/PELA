import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, ConfirmDialog, Input, Mascot, PasswordField, Screen } from '../../../core/ui/components';
import { PelaIcon } from '../../../core/ui/icons';
import { formatNumber } from '../../../core/ui/logic/display';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { PASSWORD_MAX } from '../../auth/presentation/authForms';
import type { DeletionRow } from '../application/accountRules';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { AccountAlertView, AccountOfflineNotice } from './AccountParts';
import { pendingMessage } from './pendingMessage';
import { useDeleteAccountViewModel } from './useAccountViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 46 Xóa tài khoản vĩnh viễn (Figma 669:27848; UC-04 Account.Delete, BR-33): liệt kê những gì sẽ mất (số liệu từ hồ
 * sơ), thời gian lưu trước khi xóa hẳn do server quy định. Còn bài chưa đồng bộ thì cảnh báo như khi đăng xuất (BR-13).
 */
export function DeleteAccountScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useDeleteAccountViewModel();
  const pending = vm.check && vm.check !== 'checking' && vm.check.kind === 'pending' ? vm.check : null;

  const next = async () => {
    const r = await vm.startCheck();
    if (r.kind === 'clear') nav.navigate('DeleteAccountConfirm');
  };

  if (vm.status !== 'ready') {
    return (
      <Screen edges={['bottom']}>
        <LearningStateView kind={vm.status} onRetry={() => void vm.retry()} />
      </Screen>
    );
  }
  const rowText = (r: DeletionRow) =>
    r.key === 'starsStreak'
      ? t('account.delete.loss.starsStreak', { stars: formatNumber(r.stars, i18n.language), streak: formatNumber(r.streak, i18n.language) })
      : r.key === 'friends'
        ? t('account.delete.loss.friends', { count: r.count })
        : t(`account.delete.loss.${r.key}`);

  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.content}
      footer={
        <View style={styles.footer}>
          <Button
            label={t('account.delete.continue')}
            size="lg"
            variant="danger"
            fullWidth
            disabled={!vm.online}
            loading={vm.check === 'checking'}
            onPress={() => void next()}
            testID="delete-continue"
          />
          <Button label={t('account.delete.keep')} size="lg" variant="secondary" fullWidth onPress={() => nav.goBack()} testID="delete-keep" />
        </View>
      }
    >
      <AccountOfflineNotice online={vm.online} />
      <View style={styles.hero}>
        <PelaIcon name="Warning" size={80} />
        <Text style={[theme.typeScale.h1, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('account.delete.title')}
        </Text>
        <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('account.delete.intro')}</Text>
      </View>
      <View style={[styles.list, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.xl }]} testID="delete-loss">
        {vm.summary.map((r) => (
          <View key={r.key} style={styles.item}>
            <PelaIcon name={LOSS_ICON[r.key]} size={22} color={r.key === 'badges' ? theme.componentColors.podium.gold.fill : undefined} />
            <Text style={[theme.typeScale.bodyStrong, styles.flex, { color: theme.colors.textPrimary }]}>{rowText(r)}</Text>
          </View>
        ))}
      </View>
      <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]} testID="delete-retention">
        {vm.retentionDays ? t('account.delete.retention', { count: vm.retentionDays }) : t('account.delete.retentionUnknown')}
      </Text>

      <ConfirmDialog
        visible={pending !== null}
        destructive
        title={t('account.delete.outbox.title')}
        message={pending ? pendingMessage(t, pending, 'delete') : ''}
        cancelLabel={t('account.delete.outbox.syncFirst')}
        confirmLabel={t('account.delete.outbox.anyway')}
        illustration={<Mascot pose="comfort" width={72} />}
        onCancel={() => void next()}
        onDismiss={vm.dismissCheck}
        onConfirm={() => {
          vm.dismissCheck();
          nav.navigate('DeleteAccountConfirm');
        }}
        testID="delete-outbox-dialog"
      />
    </Screen>
  );
}

/** 46b Nhập mật khẩu để xóa (Figma 669:28822): nút xóa chỉ mở khi đã nhập mật khẩu; sai mật khẩu báo dưới ô. */
export function DeleteConfirmScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useDeleteAccountViewModel();
  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.content}
      footerWithKeyboard
      footer={
        <View style={styles.footer}>
          <Button
            label={t('account.delete.submit')}
            size="lg"
            variant="danger"
            fullWidth
            disabled={!vm.canDelete}
            loading={vm.busy}
            onPress={vm.submit}
            testID="delete-submit"
          />
          <Button label={t('common.cancel')} size="lg" variant="secondary" fullWidth onPress={() => nav.popTo('Settings')} testID="delete-cancel" />
        </View>
      }
    >
      <AccountOfflineNotice online={vm.online} />
      <AccountAlertView alert={vm.alert} />
      <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>
        {vm.hasPassword ? t('account.delete.confirmBody') : vm.otpSent ? t('account.delete.otpBody') : t('account.delete.confirmBodyGoogle')}
      </Text>
      <Controller
        control={vm.control}
        name="password"
        render={({ field, fieldState }) =>
          vm.hasPassword ? (
          <PasswordField
            ref={field.ref}
            label={t('account.delete.passwordLabel')}
            placeholder={t('account.delete.passwordPlaceholder')}
            value={field.value}
            onChangeText={(v) => {
              field.onChange(v);
              vm.clearFieldError();
            }}
            onBlur={field.onBlur}
            maxLength={PASSWORD_MAX}
            autoComplete="current-password"
            returnKeyType="done"
            onSubmitEditing={vm.submit}
            errorMessage={fieldState.error?.message ? t(`account.error.${fieldState.error.message}`) : vm.fieldError ? t(`account.error.${vm.fieldError}`) : undefined}
            testID="delete-password"
          />
          ) : (
            <Input
              ref={field.ref}
              label={vm.otpSent ? t('account.delete.otpLabel') : t('account.delete.wordLabel')}
              placeholder={vm.otpSent ? t('account.delete.otpPlaceholder') : t('account.delete.wordPlaceholder')}
              value={field.value}
              onChangeText={(v) => {
                field.onChange(v);
                vm.clearFieldError();
              }}
              onBlur={field.onBlur}
              autoCapitalize={vm.otpSent ? 'none' : 'characters'}
              keyboardType={vm.otpSent ? 'number-pad' : 'default'}
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={vm.submit}
              errorMessage={fieldState.error?.message ? t(`account.error.${fieldState.error.message}`) : vm.fieldError ? t(`account.error.${vm.fieldError}`) : undefined}
              testID="delete-word"
            />
          )
        }
      />
      {vm.otpSent ? (
        <Button
          label={vm.resendSeconds > 0 ? t('account.delete.resendIn', { count: vm.resendSeconds }) : t('account.delete.resend')}
          variant="ghost"
          size="sm"
          disabled={!vm.canResend}
          onPress={() => void vm.resend()}
          testID="delete-resend"
        />
      ) : null}
    </Screen>
  );
}

// Figma 46: Progress, Star, Badge, Friends. Kho icon chưa có Progress và Badge nên dùng Target và Crown (ghi ở design-gaps).
const LOSS_ICON = { progress: 'Target', starsStreak: 'Star', badges: 'Crown', friends: 'Friends' } as const;

const styles = StyleSheet.create({
  content: { gap: 14 },
  hero: { alignItems: 'center', gap: 10 },
  center: { textAlign: 'center' },
  list: { padding: 14, gap: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 },
  flex: { flex: 1, minWidth: 0 },
  footer: { gap: 12 },
});
