import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, ChatBubble, Chip, IconButton, InlineAlert, Mascot, Screen } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { isNotOpen } from '../application/finalTestUseCases';
import { useFinalTestIntroViewModel } from './useFinalTestViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 25 Final Test Intro (Figma 628:16300, UC-07). Số câu, ngưỡng đạt, lượt còn lấy từ server (không ghi cứng 3 lượt);
 * không có thời gian (FLOW-10). Cần mạng để bắt đầu (FLOW-13). Đang khoá thì sang thẳng 26c.
 */
export function FinalTestIntroScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { topicId } = useRoute<RouteProp<RootStackParamList, 'FinalTestIntro'>>().params;
  const vm = useFinalTestIntroViewModel(topicId);
  const s = vm.status;
  const notOpen = s ? isNotOpen(s) : false;

  // Đang khoá: hiện 26c thay vì Intro.
  React.useEffect(() => {
    if (s?.locked) nav.replace('FinalTestResult', { topicId, result: null, status: s });
  }, [s, nav, topicId]);

  const back = (
    <IconButton
      variant="ghost"
      accessibilityLabel={t('common.back')}
      renderIcon={(c, sz) => <UIIcon name="ArrowLeft" size={sz} color={c} />}
      onPress={() => nav.goBack()}
      testID="ft-back"
    />
  );

  if (!s) {
    return (
      <Screen>
        {back}
        <LearningStateView
          kind={vm.error === 'attemptInProgress' ? 'unknown' : (vm.error ?? 'loading')}
          onRetry={vm.retry}
          offlineBody={t('finalTest.offlineBody')}
          errorBody={vm.error === 'attemptInProgress' ? t('finalTest.error.attemptInProgress') : undefined}
        />
      </Screen>
    );
  }

  const row = (icon: 'List' | 'Target', text: string, last = false) => (
    <View style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: theme.colors.borderDefault }]}>
      <PelaIcon name={icon} size={24} />
      <Text style={[theme.typeScale.bodyBold, styles.flex, { color: theme.colors.textPrimary }]}>{text}</Text>
    </View>
  );

  return (
    <Screen
      contentStyle={styles.gap14}
      footer={
        s.passed ? (
          <Button label={t('finalTest.intro.backToRoadmap')} size="lg" fullWidth variant="secondary" onPress={() => nav.goBack()} />
        ) : (
          <Button
            label={t(vm.resumeAvailable ? 'finalTest.intro.resume' : 'finalTest.intro.start')}
            size="lg"
            fullWidth
            disabled={!vm.online || vm.attemptsLeft === 0 || notOpen}
            loading={vm.busy}
            onPress={() => vm.start(() => nav.navigate('FinalTestSession', { topicId }))}
            testID="ft-start"
          />
        )
      }
    >
      {back}
      <View style={styles.greeting}>
        <Mascot pose="cheer" width={100} />
        <View style={styles.flex}>
          <ChatBubble message={t('finalTest.intro.bubble', { topic: s.topicName })} size="sm" />
        </View>
      </View>
      <View style={styles.titleRow}>
        <PelaIcon name="Exam" size={32} />
        <Text style={[theme.typeScale.h1, styles.flex, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('finalTest.intro.title', { topic: s.topicName })}
        </Text>
      </View>
      <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('finalTest.intro.subtitle', { topic: s.topicName })}</Text>
      {s.passed ? null : (
        <Chip
          label={t('finalTest.attemptsLeft', { left: vm.attemptsLeft, total: s.attemptsAllowed })}
          tone="sky"
          testID="ft-attempts"
        />
      )}
      <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
        {row('List', t('finalTest.intro.questions', { count: s.questionCount }))}
        {row('Target', t('finalTest.intro.passMark', { percent: s.passPercent }), true)}
      </View>
      {s.passed ? <InlineAlert tone="info" message={t('finalTest.intro.passed')} testID="ft-passed" /> : null}
      {notOpen && !s.passed ? <InlineAlert tone="info" message={t('finalTest.intro.notOpen')} testID="ft-not-open" /> : null}
      {!vm.online && !s.passed ? <InlineAlert tone="info" message={t('finalTest.intro.offline')} testID="ft-offline" /> : null}
      {vm.startError ? <InlineAlert message={t(`finalTest.error.${vm.startError}`)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap14: { gap: 14 },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  card: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8 },
});
