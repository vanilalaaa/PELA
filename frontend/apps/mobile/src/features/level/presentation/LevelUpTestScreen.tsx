import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AnswerOption, Button, ConfirmDialog, IconButton, InlineAlert, ProgressBar, Screen } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { formatMmSs } from '../../../core/application/countdown';
import { toChangeLevel } from '../../../app/navigation/crossTab';
import type { RootStackParamList } from '../../../app/navigation/types';
import { QuestionText, TimerChip } from '../../practice/presentation/TimedTestParts';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { useLevelUpTestViewModel } from './useLevelViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * 47c Câu hỏi lên cấp (Figma 669:29173; UC-25 bước 3–4, E2). Đồng hồ theo deadline server, không quay lại câu đã
 * trả lời. ✕ / Back: thoát giữ tiến độ (đồng hồ vẫn chạy). Hết giờ tự nộp. Câu cuối "Nộp bài" có xác nhận.
 */
export function LevelUpTestScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const vm = useLevelUpTestViewModel(
    (result) => nav.replace('LevelUpResult', { result }),
    () => nav.popTo(...toChangeLevel()),
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (vm.submit.kind === 'submitting') return true;
      nav.popTo(...toChangeLevel());
      return true;
    });
    return () => sub.remove();
  }, [nav, vm.submit.kind]);

  const q = vm.question;
  if (!q || !vm.progress) {
    return (
      <Screen>
        <LearningStateView kind="loading" />
      </Screen>
    );
  }
  const tier = t(`cefr.tier.${vm.progress.test.targetLevel}`);
  const s = vm.submit;
  return (
    <Screen
      contentStyle={styles.gap16}
      footer={
        <>
          {s.kind === 'timedOut' ? <InlineAlert tone="info" message={t('level.test.timeUpSubmitted')} /> : null}
          {s.kind === 'waitingNetwork' ? <InlineAlert message={t('level.test.timeUpOffline')} testID="level-waiting-network" /> : null}
          {s.kind === 'error' ? (
            <InlineAlert
              message={t(s.network ? 'level.test.submitNetwork' : 'level.test.submitUnknown')}
              action={<Button size="sm" variant="ghost" label={t('common.retry')} onPress={vm.submitNow} />}
              testID="level-submit-error"
            />
          ) : null}
          <Button
            label={t(vm.last ? 'level.test.submit' : 'level.test.next')}
            size="lg"
            fullWidth
            disabled={!vm.canNext}
            loading={s.kind === 'submitting'}
            onPress={() => (vm.last ? setConfirmSubmit(true) : vm.next())}
            testID="level-next"
          />
        </>
      }
    >
      <View style={styles.header}>
        <IconButton
          variant="ghost"
          accessibilityLabel={t('level.test.exit')}
          disabled={s.kind === 'submitting'}
          renderIcon={(c, sz) => <UIIcon name="Close" size={sz} color={c} />}
          onPress={() => nav.popTo(...toChangeLevel())}
          testID="level-exit"
        />
        <View style={styles.flex}>
          <ProgressBar progress={(vm.index + 1) / vm.total} height={10} />
        </View>
        {vm.remaining !== null ? (
          <TimerChip
            remainingMs={vm.remaining}
            warning={vm.warning || vm.locked}
            a11yLabel={t('level.test.timeLeftA11y', { time: formatMmSs(vm.remaining) })}
            testID="level-timer"
          />
        ) : null}
      </View>
      <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>
        {t('level.test.eyebrow', { n: vm.index + 1, total: vm.total, tier })}
      </Text>
      <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t(`level.test.instruction.${q.kind}`)}</Text>
      <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
        <QuestionText text={q.text} blankA11y={t('placement.test.blank')} />
      </View>
      <View style={styles.gap12} accessibilityRole="radiogroup">
        {q.options.map((option, i) => (
          <AnswerOption
            key={`${q.questionId}-${i}`}
            keyLabel={KEYS[i]}
            label={option}
            state={vm.locked ? (vm.selected === i ? 'selected' : 'disabled') : vm.selected === i ? 'selected' : 'idle'}
            onPress={vm.locked ? undefined : () => vm.choose(i)}
            testID={`level-option-${i}`}
          />
        ))}
      </View>
      <ConfirmDialog
        visible={confirmSubmit}
        title={t('level.test.submitTitle')}
        message={t('level.test.submitMessage')}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('level.test.submit')}
        onCancel={() => setConfirmSubmit(false)}
        onConfirm={() => {
          setConfirmSubmit(false);
          vm.submitNow();
        }}
        renderIcon={(_c, sz) => <PelaIcon name="Exam" size={sz} />}
        testID="level-submit-dialog"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap12: { gap: 12 },
  gap16: { gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  card: { paddingHorizontal: 20, paddingVertical: 24, borderRadius: 20 },
});
