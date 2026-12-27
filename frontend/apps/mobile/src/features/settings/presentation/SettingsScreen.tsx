import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Screen, ScreenHeader, SettingsGroup, SettingsRow, Toast } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { APP_VERSION } from '../../../app/appInfo';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LogoutDialog } from '../../profile/presentation/LogoutDialog';
import { useSyncStatus } from '../../sync/presentation/useSyncStatus';
import { settingsGroups, type SettingsRowId } from '../application/settingsRows';
import { useSettingsViewModel } from './useSettingsViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const ROUTES: Record<SettingsRowId, keyof RootStackParamList> = {
  editProfile: 'EditProfile',
  changePassword: 'ChangePassword',
  changeEmail: 'ChangeEmail',
  changeLevel: 'ChangeLevel',
  learningProfile: 'SurveyEdit',
  notifications: 'NotificationSettings',
  inbox: 'NotificationInbox',
  blocked: 'BlockedUsers',
  rateApp: 'RateApp',
  reportProblem: 'ReportProblem',
  help: 'Help',
  about: 'About',
};

/** 42 Cài đặt (Figma 668:27277; UC-04, UC-27, UC-28, UC-31). Đăng xuất ở cuối, trên dòng phiên bản; mở hộp 50. */
export function SettingsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootStackParamList, 'Settings'>>();
  const vm = useSettingsViewModel();
  const sync = useSyncStatus();
  const notice = route.params?.notice;
  const brand = theme.colors.textBrand;

  const icon = (id: SettingsRowId): React.ReactNode => {
    switch (id) {
      case 'editProfile':
        return <PelaIcon name="Profile" />;
      case 'changePassword':
        return <UIIcon name="Lock" size={24} color={brand} />;
      case 'changeEmail':
        return <UIIcon name="Mail" size={24} color={theme.colors.bgPrimary} />;
      case 'changeLevel':
        return <PelaIcon name="Leaderboard" />;
      case 'learningProfile':
        return <PelaIcon name="Target" />;
      case 'notifications':
        return <PelaIcon name="Bell" />;
      case 'inbox':
        return <UIIcon name="MailOpen" size={24} color={brand} />;
      case 'blocked':
        return <PelaIcon name="Block" />;
      case 'rateApp':
        return <PelaIcon name="Star" />;
      case 'reportProblem':
        return <PelaIcon name="Warning" />;
      case 'help':
        return <PelaIcon name="Chat" />;
      case 'about':
        return <PelaIcon name="Info" />;
    }
  };

  const value = (id: SettingsRowId): string | null => {
    switch (id) {
      case 'changeLevel':
        return vm.cefrLevel ? t(`cefr.tier.${vm.cefrLevel}`) : null;
      case 'notifications':
        return vm.notifications ? t(`settings.value.${vm.notifications}`) : null;
      case 'inbox':
        return vm.unread ? String(vm.unread) : null;
      case 'blocked':
        return vm.blocked ? String(vm.blocked) : null;
      default:
        return null;
    }
  };

  return (
    <View style={styles.flex}>
      <Screen contentStyle={styles.content}>
        <ScreenHeader onBack={() => nav.goBack()} backLabel={t('common.back')} title={t('settings.title')} titleSize="h1" inset testID="settings-back" />
        {settingsGroups({ hasPassword: vm.hasPassword }).map((group) => (
          <SettingsGroup key={group.id} title={t(`settings.group.${group.id}`)} testID={`settings-group-${group.id}`}>
            {group.rows.map((id) => (
              <SettingsRow
                key={id}
                label={t(`settings.row.${id}`)}
                icon={icon(id)}
                value={value(id)}
                onPress={() => nav.navigate(ROUTES[id] as never)}
                testID={`settings-row-${id}`}
              />
            ))}
          </SettingsGroup>
        ))}
        <SettingsGroup title={t('settings.group.sync')} testID="settings-group-sync">
          <SettingsRow
            label={t('settings.row.sync')}
            icon={<UIIcon name="Restart" size={24} color={brand} />}
            value={sync.label}
            hideCaret
            disabled={sync.running || !sync.online}
            onPress={sync.syncNow}
            accessibilityHint={t('settings.sync.hint')}
            testID="settings-row-sync"
          />
        </SettingsGroup>
        <SettingsGroup>
          <SettingsRow
            label={t('settings.row.deleteAccount')}
            icon={<UIIcon name="Trash" size={24} color={theme.colors.warnAccent} />}
            danger
            onPress={() => nav.navigate('DeleteAccount')}
            testID="settings-row-deleteAccount"
          />
        </SettingsGroup>
        <SettingsGroup>
          <SettingsRow
            label={t('settings.row.logout')}
            icon={<UIIcon name="Logout" size={24} color={brand} />}
            hideCaret
            disabled={vm.logout.state === 'checking'}
            onPress={vm.logout.request}
            testID="logout"
          />
        </SettingsGroup>
        <Text style={[theme.typeScale.captionBold, styles.version, { color: theme.colors.textTertiary }]} testID="settings-version">
          {t('settings.version', { version: APP_VERSION })}
        </Text>
        {__DEV__ ? (
          <Button label={t('nav.action.devUiKit')} variant="ghost" fullWidth onPress={() => nav.navigate('DevUiKit')} testID="settings-dev-ui-kit" />
        ) : null}
      </Screen>
      <LogoutDialog flow={vm.logout} testID="settings-logout-dialog" />
      <Toast message={notice ? t(`account.toast.${notice}`) : null} onHide={() => nav.setParams({ notice: undefined })} testID="settings-toast" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 16 },
  version: { textAlign: 'center' },
});
