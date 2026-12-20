import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useUseCases } from '../../../app/UseCasesContext';
import { useLearnerStats } from '../../../app/hooks/useLearnerStats';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { useSession } from '../../../app/session/sessionStore';
import type { PracticeStackParamList, RootStackParamList } from '../../../app/navigation/types';
import { useInTabs } from '../../../app/navigation/useInTabs';
import { ModeCard, Screen, StatPill } from '../../../core/ui/components';
import { PelaIcon } from '../../../core/ui/icons';
import { formatDayMonth } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import { hubChallengeSummary, upcomingWeeklyDate } from '../application/practiceHub';
import type { PracticeHub } from '../application/types';

type Nav = NativeStackNavigationProp<RootStackParamList & PracticeStackParamList>;

/** 'YYYY-MM-DD' là ngày theo lịch, không phải mốc UTC. */
const localDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, m! - 1, d);
};

/** 35 Practice Hub (UC-08, UC-09): Thử thách hôm nay, Luyện nghe, Luyện viết; pill sao/streak do server tính. */
export function PracticeHubScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const inTabs = useInTabs();
  const nav = useNavigation<Nav>();
  const { challenge } = useUseCases();
  const hub = useSnapshotResource('practiceHub', challenge.hubSnapshots, challenge.getHub);
  const stats = useLearnerStats();
  const userId = useSession((s) => s.me?.userId ?? null);
  const [pending, setPending] = useState(false);
  const refresh = hub.refresh;

  useFocusEffect(
    useCallback(() => {
      if (userId) void challenge.pendingCount(userId).then((n) => setPending(n > 0));
    }, [challenge, userId]),
  );
  useEffect(
    () =>
      challenge.onSettled(() => {
        setPending(false);
        void refresh();
      }),
    [challenge, refresh],
  );

  return (
    <Screen edges={inTabs ? ['top'] : ['top', 'bottom']} contentStyle={styles.content} testID="practice-hub">
      <View style={styles.header}>
        <Text style={[theme.typeScale.h1, styles.title, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('practiceHub.title')}
        </Text>
        {stats ? (
          <View style={styles.pills}>
            <StatPill kind="star" value={stats.starTotal} bare testID="practice-stars" />
            <StatPill kind="streak" value={stats.currentStreak} bare testID="practice-streak" />
          </View>
        ) : null}
      </View>
      <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('practiceHub.subtitle')}</Text>

      {hub.data && hub.stale ? <StaleNotice onRetry={() => void hub.refresh()} online={hub.online} /> : null}
      {hub.data ? (
        <ChallengeModeCard hub={hub.data} pending={pending} onPress={() => nav.navigate('ChallengeSession', { type: hub.data!.challenge.type })} />
      ) : (
        <LearningStateView
          kind={hub.error ?? 'loading'}
          onRetry={() => void hub.refresh()}
          retrying={hub.loading}
          offlineBody={t('practiceHub.offlineBody')}
        />
      )}
      <ModeCard
        tone="sky"
        icon={<PelaIcon name="Listening" size={48} />}
        title={t('practiceHub.listening.title')}
        subtitle={t('practiceHub.listening.subtitle')}
        onPress={() => nav.navigate('ListeningTopics')}
        testID="practice-listening"
      />
      <ModeCard
        tone="mint"
        icon={<PelaIcon name="Writing" size={48} />}
        title={t('practiceHub.writing.title')}
        subtitle={t('practiceHub.writing.subtitle')}
        onPress={() => nav.navigate('WritingHub')}
        testID="practice-writing"
      />
    </Screen>
  );
}

function ChallengeModeCard({ hub, pending, onPress }: { hub: PracticeHub; pending: boolean; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const info = hub.challenge;
  const summary = hubChallengeSummary(info);
  const weekly = upcomingWeeklyDate(info);
  const subtitle = pending
    ? t('practiceHub.challenge.pending')
    : summary.status === 'completed'
      ? t('practiceHub.challenge.done', { earned: summary.starsEarned, max: summary.maxStars })
      : summary.status === 'in_progress'
        ? t('practiceHub.challenge.inProgress', { count: summary.maxStars })
        : `${t('practiceHub.challenge.questions', { count: summary.questionCount })} · ${t('practiceHub.challenge.maxStars', { count: summary.maxStars })}`;
  const detail = [
    hub.dueReviewCount > 0 ? t('practiceHub.challenge.due', { count: hub.dueReviewCount }) : null,
    weekly ? t('practiceHub.challenge.weeklyOpens', { date: formatDayMonth(localDate(weekly), i18n.language) }) : null,
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <ModeCard
      tone="amber"
      icon={<PelaIcon name="Bolt" size={48} />}
      title={t(`practiceHub.challenge.title.${info.type}`)}
      subtitle={subtitle}
      detail={detail || undefined}
      chip={!pending && info.status === 'not_started' ? t('practiceHub.challenge.new') : undefined}
      onPress={onPress}
      testID={`practice-challenge-${info.status}`}
    />
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingBottom: 24 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingTop: 8 },
  title: { flexGrow: 1 },
  pills: { flexDirection: 'row', gap: 8 },
});
