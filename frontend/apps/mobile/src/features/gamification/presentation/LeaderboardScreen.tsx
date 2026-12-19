import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useUseCases } from '../../../app/UseCasesContext';
import { useLearnerStats } from '../../../app/hooks/useLearnerStats';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import type { RootStackParamList } from '../../../app/navigation/types';
import {
  Button,
  LeaderboardPodium,
  LeaderboardRow,
  Mascot,
  Screen,
  StatPill,
  Tabs,
  type LeaderboardPerson,
} from '../../../core/ui/components';
import { PressFade } from '../../../core/ui/components/PressFade';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import { hasNoFriends, leaderboardLayout } from '../application/leaderboardUseCases';
import type { LeaderboardEntry, LeaderboardPeriod, LeaderboardScope } from '../application/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 27 Xếp hạng (UC-12, BR-12, BR-31): bạn bè hoặc toàn cầu, tuần này hoặc mọi lúc. Server xếp hạng; không phân trang
 * (toàn cầu là Top 100), mình ngoài danh sách thì ghim ở đáy.
 */
export function LeaderboardScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { leaderboard } = useUseCases();
  const [scope, setScope] = useState<LeaderboardScope>('friends');
  const [period, setPeriod] = useState<LeaderboardPeriod>('weekly');
  const board = useSnapshotResource(`leaderboard.${scope}.${period}`, leaderboard.snapshots(scope, period), () => leaderboard.get(scope, period));
  const stats = useLearnerStats();
  const { refresh } = board;

  useEffect(() => {
    void refresh();
  }, [refresh, scope, period]);

  const person = (e: LeaderboardEntry): LeaderboardPerson => ({
    rank: e.rank,
    name: e.fullName,
    avatarUrl: e.avatarUrl,
    stars: e.starTotal,
    isMe: e.isMe,
    period,
    level: e.cefrLevel,
    onPress: e.isMe ? undefined : () => nav.navigate('UserProfile', { userId: e.userId }),
    testID: `leaderboard-${e.userId}`,
  });

  // Dữ liệu của tab khác còn đang hiển thị thì coi như chưa có.
  const data = board.data && board.data.scope === scope && board.data.period === period ? board.data : null;
  const layout = data ? leaderboardLayout(data) : null;

  const header = (
    <View style={styles.head}>
      {data && board.stale && !board.loading ? <StaleNotice onRetry={() => void refresh()} online={board.online} /> : null}
      {period === 'weekly' ? (
        <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]} testID="leaderboard-caption">
          {t('leaderboard.starsCaption.weekly')}
        </Text>
      ) : null}
      {layout && layout.podium.length > 0 ? <LeaderboardPodium people={layout.podium.map(person)} testID="leaderboard-podium" /> : null}
    </View>
  );

  const footer =
    data && hasNoFriends(data) ? (
      <View style={styles.invite} testID="leaderboard-no-friends">
        <Mascot pose="reassure" width={100} />
        <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('leaderboard.noFriends')}</Text>
        <View style={styles.action}>
          <Button label={t('leaderboard.invite')} onPress={() => nav.navigate('Friends')} testID="leaderboard-invite" />
        </View>
      </View>
    ) : undefined;

  return (
    <Screen edges={['top']} scroll={false} contentStyle={styles.screen} testID="leaderboard">
      <View style={styles.titleRow}>
        <Text style={[theme.typeScale.h1, styles.flex, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('leaderboard.title')}
        </Text>
        {stats ? <StatPill kind="star" value={stats.starTotal} bare testID="leaderboard-stars" /> : null}
      </View>
      <Tabs
        items={[
          { key: 'weekly', label: t('leaderboard.period.weekly') },
          { key: 'all_time', label: t('leaderboard.period.all_time') },
        ]}
        value={period}
        onChange={setPeriod}
        testID="leaderboard-period"
      />
      <View style={styles.scopes} accessibilityRole="tablist" testID="leaderboard-scope">
        {(['friends', 'global'] as const).map((key) => {
          const active = key === scope;
          return (
            <PressFade
              key={key}
              onPress={() => setScope(key)}
              accessibilityRole="tab"
              accessibilityLabel={t(`leaderboard.scope.${key}`)}
              accessibilityState={{ selected: active }}
              style={[styles.scope, { borderBottomColor: active ? theme.colors.textBrand : 'transparent' }]}
            >
              <Text style={[theme.typeScale.tab, { color: active ? theme.colors.textBrand : theme.colors.textTertiary }]}>
                {t(`leaderboard.scope.${key}`)}
              </Text>
            </PressFade>
          );
        })}
      </View>
      {!data ? (
        <LearningStateView
          kind={board.error ?? 'loading'}
          onRetry={() => void refresh()}
          retrying={board.loading}
          offlineBody={t('leaderboard.offlineBody')}
        />
      ) : data.entries.length === 0 ? (
        <View style={styles.invite} testID="leaderboard-empty">
          <Mascot pose="reassure" width={100} />
          <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('leaderboard.empty')}</Text>
        </View>
      ) : (
        <FlatList
          key={`${scope}.${period}`}
          style={styles.flex}
          contentContainerStyle={styles.list}
          data={layout!.rows}
          keyExtractor={(e) => e.userId}
          renderItem={({ item }) => <LeaderboardRow {...person(item)} />}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          showsVerticalScrollIndicator={false}
          testID="leaderboard-list"
        />
      )}
      {layout?.pinned ? <LeaderboardRow {...person(layout.pinned)} testID="leaderboard-pinned" /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, gap: 12, paddingBottom: 8 },
  scopes: { flexDirection: 'row', gap: 24, borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: 'transparent' },
  scope: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 3, marginBottom: -2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 },
  head: { gap: 12, paddingBottom: 6 },
  list: { gap: 6, paddingBottom: 8 },
  invite: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  action: { alignSelf: 'center' },
});
