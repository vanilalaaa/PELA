import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, ConfirmDialog, InlineAlert, RankBadge, Screen, Select } from '../../../core/ui/components';
import { PelaIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { formatDateTime } from '../../../core/ui/logic/dateFormat';
import { toMainTab } from '../../../app/navigation/crossTab';
import type { RootStackParamList } from '../../../app/navigation/types';
import type { CefrLevel } from '../../../domain/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { LevelActionError } from './LevelActionError';
import { useChangeLevelViewModel } from './useLevelViewModels';
import { TIER } from './tier';
import { waitMessage } from './waitMessage';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 47 Đổi cấp bậc (Figma 669:27950; UC-25, BR-28, FLOW-3, FLOW-5). Chọn được cả cấp thấp hơn (áp dụng ngay sau
 * xác nhận). Số ngày chờ, ngưỡng lấy từ server. E3: chưa thi lại được thì hiện thời điểm mở. Lượt dở: khoá Select.
 */
export function ChangeLevelScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useChangeLevelViewModel();
  const [confirmDown, setConfirmDown] = useState(false);
  const o = vm.overview;

  if (!o) {
    return (
      <Screen edges={['bottom']}>
        <LearningStateView kind={vm.error ?? 'loading'} onRetry={vm.retry} offlineBody={t('level.offlineBody')} />
      </Screen>
    );
  }
  const tier = (l: CefrLevel) => t(`cefr.tier.${l}`);
  const inProgress = vm.inProgressTarget;
  const blockedUp = vm.direction === 'up' && vm.cooldown && !inProgress;

  const footer = inProgress ? (
    <Button label={t('level.change.resume')} size="lg" fullWidth disabled={!vm.online} loading={vm.busy === 'start'} onPress={() => nav.navigate('LevelUpTest')} testID="level-resume" />
  ) : vm.direction === 'down' ? (
    <Button label={t('level.change.moveDown')} size="lg" fullWidth variant="secondary" disabled={!vm.online || vm.busy !== null} onPress={() => setConfirmDown(true)} testID="level-move-down" />
  ) : (
    <Button
      label={t('level.change.takeTest')}
      size="lg"
      fullWidth
      disabled={!vm.online || blockedUp || !vm.target}
      onPress={() => vm.target && nav.navigate('LevelUpIntro', { target: vm.target })}
      testID="level-take-test"
    />
  );

  return (
    <Screen edges={['bottom']} contentStyle={styles.gap16} footer={footer}>
      <View style={styles.center}>
        <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{t('level.change.current')}</Text>
        <RankBadge tier={TIER[o.currentLevel]} width={104} />
        <Text style={[theme.typeScale.h1, styles.centerText, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {tier(o.currentLevel)}
        </Text>
      </View>
      <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('level.change.body')}</Text>
      {inProgress ? (
        <InlineAlert tone="info" message={t('level.change.inProgress', { tier: tier(inProgress) })} testID="level-in-progress" />
      ) : null}
      <Select
        label={t('level.change.select')}
        value={inProgress ?? vm.target}
        disabled={inProgress !== null}
        onChange={(v) => vm.setTarget(v)}
        options={vm.options.map((op) => ({
          value: op.cefrLevel,
          label: `${tier(op.cefrLevel)} · ${t(op.direction === 'up' ? 'level.change.up' : 'level.change.down')}`,
          leading: <RankBadge tier={TIER[op.cefrLevel]} width={22} />,
        }))}
        testID="level-select"
      />
      {blockedUp && o.nextAttemptAt ? (
        <InlineAlert
          message={waitMessage(t, o.nextAttemptAt, 'level.change.cooldown', 'level.change.cooldownHours')}
          detail={t('level.change.cooldownAt', { time: formatDateTime(o.nextAttemptAt, i18n.language) })}
          testID="level-cooldown"
        />
      ) : null}
      {vm.direction !== 'down' ? (
        <View style={[styles.info, { backgroundColor: theme.colors.infoBg }]}>
          <InfoRow icon="Calendar" text={t('level.change.ruleWait', { count: o.testConfig.retryWaitDays })} />
          <InfoRow icon="Target" text={t('level.change.rulePass', { percent: o.testConfig.passPercent })} />
          <InfoRow icon="Shield" text={t('level.change.ruleKeep')} />
        </View>
      ) : null}
      {!vm.online ? <InlineAlert tone="info" message={t('level.change.offline')} /> : null}
      {vm.actionError ? (
        <LevelActionError error={vm.actionError} busy={vm.busy === 'start'} onResume={(l) => void vm.resumeAt(() => nav.navigate('LevelUpTest'), l)} />
      ) : null}
      <ConfirmDialog
        visible={confirmDown}
        title={t('level.change.downTitle', { tier: vm.target ? tier(vm.target) : '' })}
        message={t('level.change.downMessage', { tier: vm.target ? tier(vm.target) : '', current: tier(o.currentLevel) })}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('level.change.downConfirm')}
        onCancel={() => setConfirmDown(false)}
        onConfirm={() => {
          setConfirmDown(false);
          void vm.moveDown(() => nav.popTo(...toMainTab({ screen: 'Roadmap' })));
        }}
        renderIcon={() => (vm.target ? <RankBadge tier={TIER[vm.target]} width={30} /> : null)}
        testID="level-down-dialog"
      />
    </Screen>
  );
}

function InfoRow({ icon, text }: { icon: 'Calendar' | 'Target' | 'Shield'; text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.infoRow}>
      {icon === 'Calendar' ? <PelaIcon name="Timer" size={20} /> : <PelaIcon name={icon} size={20} />}
      <Text style={[theme.typeScale.captionBold, styles.flex, { color: theme.colors.textLink }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap16: { gap: 16 },
  center: { alignItems: 'center', gap: 10 },
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
  info: { gap: 10, padding: 14, borderRadius: 20 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
