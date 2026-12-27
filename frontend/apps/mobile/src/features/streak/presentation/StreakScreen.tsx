import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, ChatBubble, InlineAlert, Mascot, Screen, ScreenHeader, StreakRestoreCard, StreakWeek, TonePill } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { formatDayMonth } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { firstOfNextMonth } from '../application/streakUseCases';
import { useStreakViewModel } from './useStreakViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 33 Streak (Figma 667:25226), 33c Mất streak (667:27923), 33d Khôi phục (667:28062, sau 667:28215). UC-13, BR-11, BR-27.
 * Số streak, lượt khôi phục và lịch tuần đều do server tính (BR-23).
 */
export function StreakScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useStreakViewModel();
  const s = vm.status;
  const header = <ScreenHeader onBack={() => nav.goBack()} backLabel={t('common.back')} title={t('nav.title.Streak')} titleSize="h1" inset testID="streak-back" />;

  if (!s || !vm.mode || !vm.week) {
    return (
      <Screen contentStyle={styles.content}>
        {header}
        <LearningStateView kind={vm.state.status === 'error' ? vm.state.kind : 'loading'} onRetry={vm.retry} offlineBody={t('streak.offlineBody')} />
      </Screen>
    );
  }

  const mode = vm.mode;
  const offer = mode === 'restorable' || mode === 'restoreExhausted';
  const weekdays = t('streak.weekdays', { returnObjects: true }) as string[];
  const left = Math.max(0, s.restore.restoresPerMonth - s.restore.restoresUsed);
  const resetDate = formatDayMonth(new Date(`${firstOfNextMonth(vm.today)}T00:00:00`), i18n.language);
  const goLearn = () => nav.navigate('Main', { screen: 'Roadmap' });

  const bubble: { tone: 'sky' | 'coral' | 'mint'; key: string } | null = vm.justRestored
    ? { tone: 'mint', key: 'restored' }
    : mode === 'restorable'
      ? { tone: 'sky', key: vm.pending !== null && vm.pending > 0 ? 'restorableCount' : 'restorable' }
      : mode === 'restoreExhausted'
        ? { tone: 'coral', key: 'restoreExhausted' }
        : mode === 'lost'
          ? { tone: 'coral', key: 'lost' }
          : mode === 'none'
            ? { tone: 'sky', key: 'none' }
            : null;
  /** 33d: số streak đang chờ khôi phục thay cho số 0 của server (chuỗi đã đứt chưa được khôi phục). */
  const shownNumber = mode === 'restorable' && vm.pending !== null ? vm.pending : s.currentStreak;
  const pose = vm.justRestored ? 'celebrate' : mode === 'active' ? null : offer && mode === 'restorable' ? 'guide' : 'comfort';
  const muted = mode !== 'active';

  return (
    <Screen
      contentStyle={styles.content}
      footer={
        offer ? (
          <View style={styles.footer}>
            {vm.error ? <InlineAlert message={t(`streak.restore.error.${vm.error}`)} testID="streak-restore-error" /> : null}
            <Text style={[theme.typeScale.captionBold, styles.center, { color: theme.colors.textTertiary }]}>
              {mode === 'restorable' ? t('streak.restore.deadline') : t('streak.restore.exhaustedHint')}
            </Text>
            <Button
              label={t('streak.restore.action')}
              size="lg"
              fullWidth
              disabled={mode === 'restoreExhausted'}
              loading={vm.restoring}
              onPress={vm.restore}
              renderLeftIcon={(c, size) => <UIIcon name="Restart" size={size} color={c} />}
              testID="streak-restore"
            />
            <Button label={t('streak.restore.decline')} variant="ghost" size="lg" fullWidth onPress={vm.decline} testID="streak-decline" />
          </View>
        ) : mode === 'active' && !vm.justRestored ? (
          <InlineAlert tone="info" large title={t('streak.ruleTitle')} message={t('streak.rule')} testID="streak-rule" />
        ) : (
          <Button label={t(vm.justRestored ? 'streak.cta.learn' : 'streak.cta.start')} size="lg" fullWidth onPress={goLearn} testID="streak-cta" />
        )
      }
    >
      {header}
      <View style={styles.hero}>
        {bubble ? (
          <View style={styles.bubble}>
            <ChatBubble
              tone={bubble.tone}
              message={t(`streak.bubble.${bubble.key}`, { count: vm.pending ?? s.currentStreak })}
              tail="bottom-left"
              testID="streak-bubble"
            />
          </View>
        ) : null}
        {pose ? <Mascot pose={pose} width={mode === 'restorable' ? 116 : 124} /> : null}
        {mode === 'restorable' && vm.pending === null ? (
          <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textDisabled }]}>{t('streak.pendingLabel')}</Text>
        ) : (
          <>
            <View style={styles.numberRow}>
              {muted && mode !== 'restorable' ? (
                <View style={styles.fadedFlame}>
                  <PelaIcon name="Streak" size={44} />
                </View>
              ) : null}
              <Text style={[theme.typeScale.numberXl, { color: muted ? theme.colors.textDisabled : theme.tones.streak.fg }]} testID="streak-number" accessibilityLabel={t('streak.days', { count: shownNumber })}>
                {shownNumber}
              </Text>
            </View>
            {mode === 'restorable' ? (
              <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textDisabled }]}>{t('streak.pendingDays')}</Text>
            ) : vm.justRestored ? null : (
              <Text style={[theme.typeScale.bodyLg, { color: muted ? theme.colors.textTertiary : theme.tones.streak.fg }]}>{t('streak.consecutive')}</Text>
            )}
          </>
        )}
        {mode === 'active' && !vm.justRestored && s.longestStreak > 0 ? (
          <TonePill
            label={t('streak.record', { count: s.longestStreak })}
            backgroundColor={theme.tones.streak.bg}
            color={theme.tones.streak.fg}
            renderIcon={(c) => <UIIcon name="Trophy" size={16} color={c} />}
            testID="streak-record"
          />
        ) : null}
      </View>
      <StreakWeek
        title={t('streak.week')}
        days={vm.week.map((d) => ({
          label: weekdays[d.weekday] ?? '',
          state: d.state === 'restored' ? 'done' : d.state,
          accessibilityLabel: `${weekdays[d.weekday] ?? ''}, ${t(`streak.dayState.${d.state}`)}`,
        }))}
        testID="streak-week"
      />
      {offer || vm.justRestored ? (
        <StreakRestoreCard
          title={t('streak.restore.cardTitle')}
          subtitle={left > 0 ? t('streak.restore.cardSub', { left, total: s.restore.restoresPerMonth, date: resetDate }) : t('streak.restore.cardSubNone', { total: s.restore.restoresPerMonth, date: resetDate })}
          remaining={left}
          total={s.restore.restoresPerMonth}
          testID="streak-restore-card"
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14 },
  hero: { alignItems: 'center', gap: 6 },
  bubble: { alignSelf: 'stretch', alignItems: 'flex-end', paddingRight: 28 },
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fadedFlame: { opacity: 0.35 },
  footer: { gap: 6, alignSelf: 'stretch' },
  center: { textAlign: 'center' },
});
