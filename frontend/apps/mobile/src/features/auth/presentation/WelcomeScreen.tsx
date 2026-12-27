import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, DividerText, InlineAlert, Logo, Screen } from '../../../core/ui/components';
import { formatDate } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import { useSession } from '../../../app/session/sessionStore';
import type { AuthStackParamList } from '../../../app/navigation/types';
import { GoogleSignInRow } from './GoogleSignInRow';
import { useGoogleLogin } from './useGoogleLogin';

/**
 * 01 Welcome (Figma 612:14219): logo giữa màn, khối nút dưới (gap 12, đáy 44). Đăng nhập Google luôn lưu phiên
 * (UC-01 3.0); Apple ẩn (GAP-8, CO-6).
 */
export function WelcomeScreen() {
  const { t, i18n } = useTranslation();
  const notice = useSession((st) => st.notice);
  const theme = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();
  const google = useGoogleLogin();
  return (
    <Screen scroll={false} contentStyle={styles.content}>
      {notice ? (
        <InlineAlert
          tone="info"
          message={t('account.deleted.notice', { date: formatDate(notice.deletionDate, i18n.language) ?? '' })}
          testID="welcome-deleted-notice"
        />
      ) : null}
      <View style={[styles.hero, { gap: theme.spacing['2md'] }]}>
        <Logo accessibilityLabel={t('auth.logo')} />
        <Text style={[theme.typeScale.bodyLg, { color: theme.colors.textSecondary, textAlign: 'center' }]}>
          {t('auth.welcome.tagline')}
        </Text>
      </View>
      <View style={[styles.actions, { gap: theme.spacing['2sm'] }]}>
        <Button label={t('auth.register')} size="lg" fullWidth onPress={() => nav.navigate('Register')} testID="welcome-register" />
        <Button label={t('auth.login')} size="lg" variant="secondary" fullWidth onPress={() => nav.navigate('Login')} testID="welcome-login" />
        <DividerText label={t('auth.orContinueWith')} />
        <GoogleSignInRow google={google} testID="welcome-google" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'space-between' },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { paddingBottom: 20 },
});
