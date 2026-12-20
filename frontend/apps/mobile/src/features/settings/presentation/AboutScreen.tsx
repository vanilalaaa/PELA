import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Mascot, Screen, ScreenHeader, SettingsGroup, SettingsRow } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import { APP_VERSION } from '../../../app/appInfo';
import { useUseCases } from '../../../app/UseCasesContext';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { useRemoteContent } from '../../../app/hooks/useRemoteContent';

/** Giới thiệu (Settings.About, openapi `/settings/about`): mô tả, điều khoản, chính sách, hỗ trợ; liên kết null thì ẩn. */
export function AboutScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { settings } = useUseCases();
  const { state, retry } = useRemoteContent(() => settings.getAbout(i18n.language));
  const links =
    state.status === 'ready'
      ? [
          { id: 'terms', url: state.data.termsUrl },
          { id: 'privacy', url: state.data.privacyUrl },
          { id: 'support', url: state.data.supportEmail ? `mailto:${state.data.supportEmail}` : null },
        ].filter((l): l is { id: string; url: string } => l.url !== null)
      : [];
  const description = state.status === 'ready' ? state.data.description : null;

  return (
    <Screen contentStyle={styles.content}>
      <ScreenHeader onBack={() => nav.goBack()} backLabel={t('common.back')} title={t('nav.title.About')} titleSize="h1" inset testID="about-back" />
      {state.status !== 'ready' ? (
        <LearningStateView kind={state.status === 'loading' ? 'loading' : state.kind} onRetry={retry} offlineBody={t('settings.offlineBody')} />
      ) : (
        <>
          <View style={styles.hero}>
            <Mascot pose="wave" width={96} />
            <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]}>{t('settings.version', { version: APP_VERSION })}</Text>
          </View>
          {description ? <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{description}</Text> : null}
          {links.length === 0 && !description ? (
            <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('settings.about.empty')}</Text>
          ) : null}
          {links.length > 0 ? (
            <SettingsGroup>
              {links.map((l) => (
                <SettingsRow key={l.id} label={t(`settings.about.${l.id}`)} onPress={() => void Linking.openURL(l.url)} testID={`about-${l.id}`} />
              ))}
            </SettingsGroup>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  hero: { alignItems: 'center', gap: 8 },
  center: { textAlign: 'center' },
});
