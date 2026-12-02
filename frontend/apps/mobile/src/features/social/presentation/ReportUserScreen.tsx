import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, IconButton, InlineAlert, Input, Radio, Screen } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { REPORT_NOTE_MAX, REPORT_REASONS } from '../application/socialRules';
import { RowCard } from './SocialParts';
import { useReportViewModel } from './useSocialViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 30 Báo cáo người dùng (Figma 667:24058, "Khác" 667:26332; UC-26, Friend.Report). Năm lý do theo SRS 4.1.34; "Khác"
 * bắt buộc ghi chú ≤ 200 ký tự. Gửi xong quay về hồ sơ kèm toast "Chặn người này"; còn báo cáo cũ đang mở thì báo
 * "đang được xem xét" (E1).
 */
export function ReportUserScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { userId, name } = useRoute<RouteProp<RootStackParamList, 'ReportUser'>>().params;
  const vm = useReportViewModel(userId, () => nav.popTo('UserProfile', { userId, reported: true }, { merge: true }));

  return (
    <Screen
      edges={['top', 'bottom']}
      contentStyle={styles.content}
      footer={
        <Button label={t('report.submit')} size="lg" fullWidth disabled={!vm.canSubmit} loading={vm.submitting} onPress={() => void vm.submit()} testID="report-submit" />
      }
    >
      <View style={styles.close}>
        <IconButton
          variant="ghost"
          accessibilityLabel={t('report.close')}
          renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />}
          onPress={() => nav.goBack()}
          testID="report-close"
        />
      </View>
      <View style={styles.head}>
        <Text style={[theme.typeScale.h1, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('report.title', { name })}
        </Text>
        <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('report.subtitle', { name })}</Text>
      </View>

      {!vm.online ? <InlineAlert tone="info" message={t('report.error.offline')} testID="report-offline" /> : null}
      {vm.error ? <InlineAlert tone={vm.error === 'pending' ? 'info' : 'warn'} message={t(`report.error.${vm.error}`)} testID="report-error" /> : null}

      <RowCard>
        {REPORT_REASONS.map((r) => (
          <Pressable
            key={r}
            onPress={() => vm.setReason(r)}
            accessibilityRole="radio"
            accessibilityState={{ checked: vm.reason === r }}
            accessibilityLabel={t(`report.reason.${r}`)}
            style={styles.reason}
            testID={`report-reason-${r}`}
          >
            <Radio checked={vm.reason === r} onPress={() => vm.setReason(r)} label={t(`report.reason.${r}`)} />
          </Pressable>
        ))}
      </RowCard>

      {vm.reason === 'other' ? (
        <View style={styles.note}>
          <Input
            label={t('report.noteLabel')}
            placeholder={t('report.notePlaceholder')}
            value={vm.note}
            onChangeText={vm.setNote}
            onBlur={vm.touchNote}
            multiline
            maxLength={REPORT_NOTE_MAX}
            errorMessage={vm.noteError ? t(`report.error.${vm.noteError}`) : undefined}
            testID="report-note"
          />
          <Text style={[theme.typeScale.caption, styles.counter, { color: theme.colors.textTertiary }]} accessibilityLiveRegion="polite">
            {t('report.noteCounter', { count: vm.note.trim().length })}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12 },
  close: { alignItems: 'flex-start', marginLeft: -12 },
  head: { gap: 6 },
  reason: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 16 },
  note: { gap: 4 },
  counter: { textAlign: 'right' },
});
