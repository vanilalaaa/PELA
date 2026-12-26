import React, { useCallback, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, InlineAlert, Screen, ScreenHeader, SettingsGroup, SettingsRow, SettingsSwitchRow, Switch, TimePickerSheet, Toast } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { ANDROID_PACKAGE } from '../../../app/appInfo';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import type { NotificationToggle } from '../application/settingsUseCases';
import { useNotificationSettingsViewModel } from './useNotificationSettingsViewModel';

/** Mở thẳng trang Thông báo của PELA trong cài đặt máy; máy không có trang đó thì mở trang thông tin ứng dụng. */
function openPushSettings(): void {
  if (Platform.OS !== 'android') {
    void Linking.openSettings();
    return;
  }
  Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [{ key: 'android.provider.extra.APP_PACKAGE', value: ANDROID_PACKAGE }]).catch(
    () => void Linking.openSettings(),
  );
}

const LEARNING: NotificationToggle[] = ['dailyReminder', 'streakAtRisk', 'newContent'];
const SOCIAL: NotificationToggle[] = ['friendRequest', 'friendOvertake', 'writingFeedback'];
/** Loại thông báo có dòng mô tả trong Figma 42b (Lời mời kết bạn không có). */
const HAS_DESCRIPTION: ReadonlySet<NotificationToggle> = new Set(['dailyReminder', 'streakAtRisk', 'newContent', 'friendOvertake', 'writingFeedback']);

/** 42b Thông báo (Figma 668:27448; UC-27). Tắt công tắc chính thì các loại bên dưới mờ và không bấm được (A1). */
export function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [picker, setPicker] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const onSaveFailed = useCallback(() => {
    setToast(t('settings.notifications.saveFailed'));
    setNonce((n) => n + 1);
  }, [t]);
  const vm = useNotificationSettingsViewModel(onSaveFailed);

  const pref = vm.pref;
  const toggleIcon = (id: NotificationToggle): React.ReactNode => {
    switch (id) {
      case 'dailyReminder':
        return <UIIcon name="Alarm" size={24} color={theme.colors.textBrand} />;
      case 'streakAtRisk':
        return <PelaIcon name="Streak" />;
      case 'newContent':
        return <PelaIcon name="Lesson" />;
      case 'friendRequest':
        return <UIIcon name="AddFriend" size={24} color={theme.colors.textBrand} />;
      case 'friendOvertake':
        return <PelaIcon name="Leaderboard" />;
      case 'writingFeedback':
        return <PelaIcon name="Chat" />;
    }
  };
  const master = theme.componentColors.masterSwitch;
  const rows = (ids: NotificationToggle[]) =>
    ids.map((id) => (
      <React.Fragment key={id}>
        <SettingsSwitchRow
          label={t(`settings.notifications.toggle.${id}`)}
          icon={toggleIcon(id)}
          description={HAS_DESCRIPTION.has(id) ? t(`settings.notifications.desc.${id}`) : undefined}
          value={pref ? pref[id] : false}
          disabled={!pref || !pref.masterEnabled}
          onChange={(v) => vm.update({ [id]: v })}
          testID={`notif-toggle-${id}`}
        />
        {id === 'dailyReminder' && pref ? (
          <SettingsRow
            label={t('settings.notifications.remindTimeValue', { time: pref.remindTime })}
            icon={<UIIcon name="CaretRight" size={24} color={theme.colors.textSecondary} />}
            hideCaret
            compact
            disabled={!pref.masterEnabled || !pref.dailyReminder}
            onPress={() => setPicker(true)}
            testID="notif-remind-time"
          />
        ) : null}
      </React.Fragment>
    ));

  return (
    <View style={styles.flex}>
      <Screen contentStyle={styles.content}>
        <ScreenHeader onBack={() => nav.goBack()} backLabel={t('common.back')} title={t('nav.title.NotificationSettings')} titleSize="h1" inset testID="notif-back" />
        {!pref ? (
          <LearningStateView
            kind={vm.state.status === 'error' ? vm.state.kind : 'loading'}
            onRetry={vm.retry}
            offlineBody={t('settings.offlineBody')}
          />
        ) : (
          <>
            {vm.permissionOff ? (
              <InlineAlert
                message={t('settings.notifications.permissionOff')}
                action={<Button label={t('settings.notifications.permissionOpen')} size="sm" variant="warn" onPress={openPushSettings} testID="notif-permission-open" />}
                testID="notif-permission-off"
              />
            ) : null}
            <View
              style={[
                styles.master,
                {
                  backgroundColor: pref.masterEnabled ? master.bgOn : master.bgOff,
                  borderColor: pref.masterEnabled ? master.borderOn : master.borderOff,
                  borderRadius: theme.radii.answer,
                },
              ]}
            >
              <PelaIcon name="Bell" state={pref.masterEnabled ? 'default' : 'inactive'} />
              <View style={styles.flex}>
                <Text style={[theme.typeScale.bodyStrong, { color: pref.masterEnabled ? master.titleOn : theme.colors.textPrimary }]}>{t('settings.notifications.master.title')}</Text>
                <Text style={[theme.typeScale.caption, { color: pref.masterEnabled ? master.subOn : theme.colors.textSecondary }]}>{t('settings.notifications.master.body')}</Text>
              </View>
              <Switch value={pref.masterEnabled} onChange={(v) => vm.update({ masterEnabled: v })} accessibilityLabel={t('settings.notifications.master.title')} testID="notif-master" />
            </View>
            <SettingsGroup title={t('settings.notifications.group.learning')} inset={14} testID="notif-group-learning">
              {rows(LEARNING)}
            </SettingsGroup>
            <SettingsGroup title={t('settings.notifications.group.social')} inset={14} testID="notif-group-social">
              {rows(SOCIAL)}
            </SettingsGroup>
            <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>
              {t('settings.notifications.systemHint')}{' '}
              <Text
                onPress={() => void Linking.openSettings()}
                accessibilityRole="link"
                style={[theme.typeScale.captionBold, { color: theme.colors.textBrand }]}
                testID="notif-open-system"
              >
                {t('settings.notifications.openSystem')}
              </Text>
            </Text>
          </>
        )}
      </Screen>
      {pref ? (
        <TimePickerSheet
          visible={picker}
          title={t('settings.notifications.picker.title')}
          value={pref.remindTime}
          hourLabel={t('settings.notifications.picker.hour')}
          minuteLabel={t('settings.notifications.picker.minute')}
          confirmLabel={t('common.save')}
          cancelLabel={t('common.cancel')}
          onClose={() => setPicker(false)}
          onConfirm={(v) => {
            setPicker(false);
            vm.update({ remindTime: v });
          }}
          testID="notif-time-picker"
        />
      ) : null}
      <Toast message={toast} tone="warn" nonce={nonce} onHide={() => setToast(null)} testID="notif-toast" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 14 },
  master: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 2 },
});
