import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, IconButton, InlineAlert, Radio, Screen, SettingsGroup, TextArea } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { REPORT_CATEGORIES } from '../application/reportForm';
import { REPORT_MESSAGE_MAX } from '../application/settingsUseCases';
import { useReportProblemViewModel } from './useReportProblemViewModel';

/**
 * Báo lỗi ứng dụng (GAP-3, UC-31; mẫu 30 Report, trạng thái đã gửi theo 30b Figma 667:26399). Chọn loại, nhập nội dung
 * ≤ 1.000 ký tự; ngữ cảnh tự đính kèm. Offline thì báo sẽ gửi khi có mạng.
 */
export function ReportProblemScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'ReportProblem'>>();
  const vm = useReportProblemViewModel(route.params);
  const close = () => nav.goBack();

  if (vm.phase === 'sent' || vm.phase === 'queued') {
    return (
      <Screen
        edges={['top', 'bottom']}
        contentStyle={styles.sent}
        footer={<Button label={t('common.close')} variant="secondary" size="lg" fullWidth onPress={close} testID="report-problem-done" />}
      >
        <View style={[styles.sentBadge, { backgroundColor: theme.componentColors.sentBadge.bg, borderRadius: theme.radii.full }]}>
          <UIIcon name="Check" size={44} color={theme.componentColors.sentBadge.fg} />
        </View>
        <Text style={[theme.typeScale.h2, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header" testID="report-problem-sent-title">
          {t(vm.phase === 'sent' ? 'settings.report.sentTitle' : 'settings.report.queuedTitle')}
        </Text>
        <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>
          {t(vm.phase === 'sent' ? 'settings.report.sentBody' : 'settings.report.queuedBody')}
        </Text>
      </Screen>
    );
  }

  return (
    <Screen
      edges={['top', 'bottom']}
      contentStyle={styles.content}
      footer={<Button label={t('settings.report.submit')} size="lg" fullWidth disabled={!vm.canSubmit} loading={vm.phase === 'sending'} onPress={vm.submit} testID="report-problem-submit" />}
    >
      <View style={styles.close}>
        <IconButton
          variant="ghost"
          accessibilityLabel={t('common.close')}
          renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />}
          onPress={close}
          testID="report-problem-close"
        />
      </View>
      <View style={styles.head}>
        <Text style={[theme.typeScale.h1, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('settings.report.title')}
        </Text>
        <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('settings.report.subtitle')}</Text>
      </View>
      {vm.offline ? <InlineAlert tone="info" message={t('settings.report.offline')} testID="report-problem-offline" /> : null}
      {vm.phase === 'failed' ? <InlineAlert message={t('settings.report.failed')} testID="report-problem-error" /> : null}
      <SettingsGroup title={t('settings.report.categoryLabel')} dividers>
        {REPORT_CATEGORIES.map((c) => (
          <Pressable
            key={c}
            onPress={() => vm.setCategory(c)}
            accessibilityRole="radio"
            accessibilityState={{ checked: vm.category === c }}
            accessibilityLabel={t(`settings.report.category.${c}`)}
            style={styles.category}
            testID={`report-problem-category-${c}`}
          >
            <Radio checked={vm.category === c} onPress={() => vm.setCategory(c)} label={t(`settings.report.category.${c}`)} />
          </Pressable>
        ))}
      </SettingsGroup>
      <TextArea
        value={vm.message}
        onChangeText={vm.setMessage}
        placeholder={t('settings.report.messagePlaceholder')}
        accessibilityLabel={t('settings.report.messageLabel')}
        counter={`${vm.message.length}/${REPORT_MESSAGE_MAX}`}
        invalid={vm.message.length > REPORT_MESSAGE_MAX}
        minHeight={140}
        disabled={vm.phase === 'sending'}
        testID="report-problem-message"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12 },
  close: { alignItems: 'flex-start', marginLeft: -12 },
  head: { gap: 6 },
  category: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 4 },
  sent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  center: { textAlign: 'center' },
  sentBadge: { width: 80, height: 80, alignItems: 'center', justifyContent: 'center' },
});
