import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, ChatBubble, IconButton, InlineAlert, Mascot, RankBadge, Screen } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { toChangeLevel } from '../../../app/navigation/crossTab';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { TIER } from './tier';
import { LevelActionError } from './LevelActionError';
import { useChangeLevelViewModel } from './useLevelViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 47b Intro bài thi lên cấp (Figma 669:28898). Số câu, thời gian (giới hạn cứng, E2), ngưỡng, số ngày chờ lấy từ
 * server (AS-12, FLOW-3). Bắt đầu cần mạng; server cấp lượt.
 */
export function LevelUpIntroScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { target } = useRoute<RouteProp<RootStackParamList, 'LevelUpIntro'>>().params;
  const vm = useChangeLevelViewModel();
  const o = vm.overview;
  const close = (
    <IconButton variant="ghost" accessibilityLabel={t('common.close')} renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />} onPress={() => nav.goBack()} />
  );
  if (!o) {
    return (
      <Screen>
        {close}
        <LearningStateView kind={vm.error ?? 'loading'} onRetry={vm.retry} offlineBody={t('level.offlineBody')} />
      </Screen>
    );
  }
  const tierName = t(`cefr.tier.${target}`);
  const row = (icon: React.ReactNode, text: string, warn = false) => (
    <View style={styles.row}>
      {icon}
      <Text style={[theme.typeScale.bodyBold, styles.flex, { color: warn ? theme.colors.warnFg : theme.colors.textPrimary }]}>{text}</Text>
    </View>
  );
  return (
    <Screen
      contentStyle={styles.gap16}
      footer={
        <Button
          label={t('level.intro.start')}
          size="lg"
          fullWidth
          disabled={!vm.online}
          loading={vm.busy === 'start'}
          onPress={() => {
            void vm.start(() => nav.replace('LevelUpTest'), target);
          }}
          testID="level-start"
        />
      }
    >
      {close}
      <View style={styles.greeting}>
        <Mascot pose="reassure" width={100} />
        <View style={styles.flex}>
          <ChatBubble message={t('level.intro.bubble')} size="sm" />
        </View>
      </View>
      <View style={styles.titleRow}>
        <PelaIcon name="Exam" size={32} />
        <Text style={[theme.typeScale.h2, styles.flex, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('level.intro.title', { tier: tierName })}
        </Text>
      </View>
      <View style={styles.badges} accessible accessibilityLabel={t('level.intro.fromTo', { from: t(`cefr.tier.${o.currentLevel}`), to: tierName })}>
        <RankBadge tier={TIER[o.currentLevel]} width={36} />
        <UIIcon name="ArrowRight" size={20} color={theme.colors.iconDefault} />
        <RankBadge tier={TIER[target]} width={36} />
      </View>
      <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
        {row(<PelaIcon name="List" size={24} />, t('level.intro.questions', { count: o.testConfig.questionCount }))}
        {row(<PelaIcon name="Timer" size={24} />, t('level.intro.duration', { count: o.testConfig.durationMinutes }))}
        {row(<PelaIcon name="Target" size={24} />, t('level.change.rulePass', { percent: o.testConfig.passPercent }))}
        {row(<UIIcon name="Undo" size={24} color={theme.colors.bgPrimary} />, t('level.intro.noBack'))}
        {row(<PelaIcon name="Warning" size={24} />, t('level.change.ruleWait', { count: o.testConfig.retryWaitDays }), true)}
      </View>
      {!vm.online ? <InlineAlert tone="info" message={t('level.change.offline')} /> : null}
      {vm.actionError ? (
        <LevelActionError
          error={vm.actionError}
          busy={vm.busy === 'start'}
          onResume={(l) => void vm.resumeAt(() => nav.replace('LevelUpTest'), l)}
          // Màn này không có ô chọn cấp: về "Đổi cấp" (tự tải lại tùy chọn khi focus).
          onChooseAgain={() => nav.popTo(...toChangeLevel())}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap16: { gap: 16 },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  card: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 4 },
});
