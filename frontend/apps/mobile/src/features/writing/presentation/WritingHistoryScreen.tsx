import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../../app/navigation/types';
import { Button, Chip, InlineAlert, Mascot, Screen } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import { scoreOutOfTen, submissionTarget, topIssues, trendBars } from '../application';
import type { HistoryItem, HistoryList, WritingError } from '../application';
import { SubmissionRow } from './SubmissionRow';
import { useWritingHistoryViewModel } from './useWritingHistoryViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/** Số cột của biểu đồ xu hướng (bài chấm gần nhất). */
const TREND_BARS = 10;
const CHART_HEIGHT = 120;

/**
 * Lịch sử bài viết (FLOW-20, UC-10 A1). Không có frame Figma: dựng theo khuôn thẻ của 39 Hub và 41 Kết quả.
 * Xu hướng điểm và loại lỗi hay gặp do server tính (API-53); màn chỉ vẽ.
 */
export function WritingHistoryScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useWritingHistoryViewModel();

  const cardStyle = [styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.card }];
  const section = (label: string) => (
    <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]} accessibilityRole="header">
      {label.toLocaleUpperCase()}
    </Text>
  );
  const caption = (text: string) => <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{text}</Text>;
  const open = (x: HistoryItem) =>
    submissionTarget(x) === 'result'
      ? nav.navigate('WritingResult', { submissionId: x.submissionId })
      : nav.navigate('WritingGrading', { submissionId: x.submissionId });

  const renderTrend = (data: HistoryList) => {
    const bars = trendBars(data.scoreTrend, TREND_BARS);
    return (
      <View style={cardStyle} testID="writing-history-trend">
        {section(t('writing.history.trendTitle'))}
        {bars.length === 0 ? (
          caption(t('writing.history.trendEmpty'))
        ) : (
          <>
            {caption(t('writing.history.trendHint', { count: bars.length }))}
            <View
              style={styles.chart}
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('writing.history.trendA11y', { count: bars.length, scores: bars.map((b) => scoreOutOfTen(b.score)).join(', ') })}
            >
              {bars.map((b) => (
                <View key={b.submissionId} style={styles.barCol}>
                  <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]} numberOfLines={1}>
                    {scoreOutOfTen(b.score)}
                  </Text>
                  <View
                    style={[
                      styles.barTrack,
                      { height: CHART_HEIGHT, borderRadius: theme.radii.sm, backgroundColor: theme.componentColors.progress.track },
                    ]}
                  >
                    <View
                      style={{ height: `${b.ratio * 100}%`, borderRadius: theme.radii.sm, backgroundColor: theme.tones.blue.accent }}
                    />
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    );
  };

  const renderIssues = (data: HistoryList) => {
    const issues = topIssues(data.topIssueCategories);
    return (
      <View style={cardStyle} testID="writing-history-issues">
        {section(t('writing.history.issuesTitle'))}
        {issues.length === 0
          ? caption(t('writing.history.issuesEmpty'))
          : issues.map((c) => (
              <View key={c.category} style={styles.issueRow}>
                <Chip label={t(`writing.category.${c.category}`, { defaultValue: c.category })} tone="coral" style={styles.issueChip} />
                <View style={styles.flex} />
                <Text style={[theme.typeScale.body, { color: theme.colors.textPrimary }]}>{t('writing.history.issueCount', { count: c.count })}</Text>
              </View>
            ))}
      </View>
    );
  };

  const renderMore = () => {
    if (vm.more === 'loading') return <ActivityIndicator color={theme.colors.textBrand} testID="writing-history-more-loading" />;
    if (vm.more === 'failed') {
      return (
        <InlineAlert
          tone="warn"
          message={t('writing.history.loadMoreFailed')}
          action={<Button size="sm" variant="ghost" label={t('common.retry')} onPress={() => void vm.loadMore()} />}
          testID="writing-history-more-failed"
        />
      );
    }
    if (!vm.hasMore) return null;
    return <Button label={t('writing.history.loadMore')} variant="secondary" fullWidth onPress={() => void vm.loadMore()} testID="writing-history-more" />;
  };

  const renderEmpty = () => (
    <View style={styles.empty} testID="writing-history-empty">
      <Mascot pose="reassure" width={100} />
      <Text style={[theme.typeScale.h3, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
        {t('writing.history.emptyTitle')}
      </Text>
      <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('writing.history.emptyBody')}</Text>
      <Button label={t('writing.history.toHub')} variant="secondary" onPress={() => nav.popTo('WritingHub')} testID="writing-history-to-hub" />
    </View>
  );

  const errorKind = (e: WritingError) => (e.kind === 'offline' || e.kind === 'network' ? e.kind : 'unknown');

  const renderBody = () => {
    const s = vm.state;
    if (s.kind === 'loading') return <LearningStateView kind="loading" />;
    if (s.kind === 'error') return <LearningStateView kind={errorKind(s.error)} onRetry={vm.retry} offlineBody={t('writing.history.offlineBody')} />;
    if (s.data.items.length === 0 && !vm.hasMore) return renderEmpty();
    return (
      <>
        {vm.stale ? <StaleNotice onRetry={vm.retry} online={vm.online} /> : null}
        {renderTrend(s.data)}
        {renderIssues(s.data)}
        <View style={cardStyle}>
          {section(t('writing.history.listTitle'))}
          {s.data.items.map((x) => (
            <SubmissionRow key={x.submissionId} item={x} onPress={() => open(x)} testID={`writing-history-${x.submissionId}`} />
          ))}
        </View>
        {renderMore()}
      </>
    );
  };

  return (
    <Screen edges={['bottom']} contentStyle={styles.content} testID="writing-history">
      {renderBody()}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 20 },
  card: { padding: 16, gap: 8 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 4 },
  barCol: { flex: 1, alignItems: 'center', gap: 4 },
  barTrack: { alignSelf: 'stretch', justifyContent: 'flex-end', overflow: 'hidden' },
  issueRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  issueChip: { alignSelf: 'center' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  center: { textAlign: 'center', alignSelf: 'stretch' },
});
