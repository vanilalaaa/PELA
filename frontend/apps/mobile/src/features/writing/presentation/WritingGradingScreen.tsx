import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { PracticeStackParamList } from '../../../app/navigation/types';
import { Button, Mascot, Screen } from '../../../core/ui/components';
import type { MascotPose } from '../../../core/ui/components';
import { formatDateTime } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { useWritingGradingViewModel } from './useWritingGradingViewModel';

type Nav = NativeStackNavigationProp<PracticeStackParamList>;

/**
 * 40b Đang chấm (UC-10, UC-23). Thêm so với Figma: hẹn chấm lại và chấm hỏng (GAP-10), chấm lâu, lỗi tải. Người học rời
 * màn được; bài vẫn được chấm và xem lại ở Lịch sử.
 */
export function WritingGradingScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { submissionId } = useRoute<RouteProp<PracticeStackParamList, 'WritingGrading'>>().params;
  const vm = useWritingGradingViewModel(submissionId);
  const s = vm.state;

  useEffect(() => {
    if (s.kind === 'graded') nav.replace('WritingResult', { submissionId });
  }, [s.kind, nav, submissionId]);

  // popTo: quay về Hub có sẵn trong stack (React Navigation 7 navigate sẽ đẩy thêm Hub mới), mở tab Đề bài.
  const toHub = () => nav.popTo('WritingHub', { tab: 'prompts' });

  if (s.kind === 'error') {
    const kind = s.error.kind === 'offline' || s.error.kind === 'network' ? s.error.kind : 'unknown';
    const missing = s.error.kind === 'submissionNotFound';
    return (
      <Screen edges={['bottom']} footer={<Button label={t('writing.grading.later')} variant="secondary" fullWidth onPress={toHub} />}>
        {missing ? (
          // Thử lại không đổi được kết quả: chỉ báo lý do.
          <LearningStateView kind="unknown" errorBody={t('writing.grading.notFound')} />
        ) : (
          <LearningStateView kind={kind} onRetry={() => void vm.retry()} offlineBody={t('writing.grading.offlineBody')} />
        )}
      </Screen>
    );
  }

  const view: { pose: MascotPose; title: string; body: string; busy: boolean; check: boolean } = (() => {
    switch (s.kind) {
      case 'retryQueued': {
        const at = formatDateTime(s.nextRetryAt, i18n.language);
        return {
          pose: 'reassure',
          title: t('writing.grading.retryTitle'),
          body: at ? t('writing.grading.retryBodyAt', { at }) : t('writing.grading.retryBody'),
          busy: false,
          check: true,
        };
      }
      case 'failed':
        return { pose: 'comfort', title: t('writing.grading.failedTitle'), body: t(vm.draftRestored ? 'writing.grading.failedBodyDraft' : 'writing.grading.failedBody'), busy: false, check: false };
      case 'slow':
        return { pose: 'reassure', title: t('writing.grading.slowTitle'), body: t('writing.grading.slowBody'), busy: false, check: true };
      default:
        return { pose: 'analyze', title: t('writing.grading.title'), body: t('writing.grading.body'), busy: true, check: false };
    }
  })();

  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.content}
      footer={
        <View style={styles.actions}>
          {view.check ? (
            <Button label={t('writing.grading.check')} size="lg" fullWidth onPress={() => void vm.retry()} testID="writing-grading-check" />
          ) : null}
          <Button
            label={s.kind === 'failed' ? t('writing.compose.backToHub') : t('writing.grading.later')}
            variant={view.check ? 'ghost' : 'secondary'}
            size="lg"
            fullWidth
            onPress={toHub}
            testID="writing-grading-later"
          />
        </View>
      }
      testID={`writing-grading-${s.kind}`}
    >
      <Mascot pose={view.pose} width={170} />
      {view.busy ? <ActivityIndicator color={theme.colors.bgPrimary} accessibilityLabel={t('writing.grading.title')} /> : null}
      <Text style={[theme.typeScale.h2, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
        {view.title}
      </Text>
      <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{view.body}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  actions: { gap: 8 },
});
