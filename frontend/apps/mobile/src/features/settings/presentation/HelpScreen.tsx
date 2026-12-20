import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Screen, ScreenHeader } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { useUseCases } from '../../../app/UseCasesContext';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { useRemoteContent } from '../../../app/hooks/useRemoteContent';

/** Trợ giúp (Settings.Help, openapi `/settings/help`): câu hỏi thường gặp, chạm để mở câu trả lời. */
export function HelpScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { settings } = useUseCases();
  const { state, retry } = useRemoteContent(() => settings.getHelp(i18n.language));
  const [open, setOpen] = useState<number | null>(null);

  return (
    <Screen contentStyle={styles.content}>
      <ScreenHeader onBack={() => nav.goBack()} backLabel={t('common.back')} title={t('nav.title.Help')} titleSize="h1" inset testID="help-back" />
      {state.status !== 'ready' ? (
        <LearningStateView kind={state.status === 'loading' ? 'loading' : state.kind} onRetry={retry} offlineBody={t('settings.offlineBody')} />
      ) : state.data.faqs.length === 0 ? (
        <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('settings.help.empty')}</Text>
      ) : (
        <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]}>
          {state.data.faqs.map((faq, i) => {
            const expanded = open === i;
            return (
              <View key={i} style={i > 0 ? [styles.divider, { borderTopColor: theme.colors.bgSurfaceAlt }] : null}>
                <Pressable
                  onPress={() => setOpen(expanded ? null : i)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  testID={`help-faq-${i}`}
                  style={styles.question}
                >
                  <Text style={[theme.typeScale.bodyStrong, styles.flex, { color: theme.colors.textPrimary }]}>{faq.question}</Text>
                  <UIIcon name={expanded ? 'CaretUp' : 'CaretDown'} size={20} color={theme.colors.textDisabled} />
                </Pressable>
                {expanded ? <Text style={[theme.typeScale.body, styles.answer, { color: theme.colors.textSecondary }]}>{faq.answer}</Text> : null}
              </View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  card: { paddingHorizontal: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  question: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8 },
  answer: { paddingHorizontal: 16, paddingBottom: 14 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
});
