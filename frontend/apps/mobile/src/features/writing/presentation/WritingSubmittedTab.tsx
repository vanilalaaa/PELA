import React from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button, Chip, InlineAlert, Mascot } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import { averageScore, historyView, scoreOutOfTen, shouldLoadMore, topIssues, trendBars } from '../application';
import type { HistoryItem, HistoryList } from '../application';
import { SubmissionRow } from './SubmissionRow';
import type { useWritingSubmittedViewModel } from './useWritingSubmittedViewModel';

/** Số cột của biểu đồ xu hướng (bài chấm gần nhất). */
const TREND_BARS = 10;
const CHART_HEIGHT = 120;

export interface WritingSubmittedTabProps {
  vm: ReturnType<typeof useWritingSubmittedViewModel>;
  onOpen: (item: HistoryItem) => void;
  /** Đặt đầu tab, trên mọi trạng thái (chip lượt chấm còn lại). */
  top?: React.ReactNode;
  /** Trạng thái rỗng: chuyển sang tab Đề bài. */
  onShowPrompts: () => void;
}

/**
 * Tab "Bài đã nộp" của Luyện viết (FLOW-20, UC-10 A1), thay màn Lịch sử riêng. Không có frame Figma (GAP-86): phần tóm
 * tắt (điểm trung bình, xu hướng, lỗi hay gặp) là đầu danh sách và cuộn cùng danh sách; cuộn tới cuối thì tải trang tiếp
 * (API-53). Điểm, xu hướng và loại lỗi do server tính; màn chỉ vẽ.
 */
export function WritingSubmittedTab({ vm, top, onOpen, onShowPrompts }: WritingSubmittedTabProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const view = historyView(vm.state, vm.hasMore);

  const cardStyle = [styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.card }];
  const section = (label: string) => (
    <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]} accessibilityRole="header">
      {label.toLocaleUpperCase()}
    </Text>
  );
  const caption = (text: string) => <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{text}</Text>;

  const renderTrend = (data: HistoryList) => {
    const bars = trendBars(data.scoreTrend, TREND_BARS);
    const average = averageScore(data.scoreTrend);
    return (
      <View style={cardStyle} testID="writing-submitted-trend">
        {section(t('writing.history.trendTitle'))}
        {average != null ? (
          <View testID="writing-submitted-average">
            <View style={styles.averageRow}>
              <Text style={[theme.typeScale.numberLg, { color: theme.colors.textBrand }]}>{scoreOutOfTen(average)}</Text>
              <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textTertiary }]}>/10</Text>
            </View>
            {/* Dòng riêng: cỡ chữ lớn thì chú thích không tràn khỏi thẻ. */}
            {caption(t('writing.history.average', { count: data.scoreTrend.length }))}
          </View>
        ) : null}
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
                  {/* Cột hẹp (10 cột, cỡ chữ lớn): thu nhỏ chữ cho vừa thay vì cắt "4…". */}
                  <Text
                    style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.6}
                  >
                    {scoreOutOfTen(b.score)}
                  </Text>
                  <View
                    style={[
                      styles.barTrack,
                      { height: CHART_HEIGHT, borderRadius: theme.radii.sm, backgroundColor: theme.componentColors.progress.track },
                    ]}
                  >
                    <View style={{ height: `${b.ratio * 100}%`, borderRadius: theme.radii.sm, backgroundColor: theme.tones.blue.accent }} />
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
      <View style={cardStyle} testID="writing-submitted-issues">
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

  const renderHeader = () => {
    if (view.kind !== 'list') return top ? <View style={styles.top}>{top}</View> : null;
    return (
      <View style={styles.header}>
        {top}
        {vm.stale ? <StaleNotice onRetry={vm.retry} online={vm.online} /> : null}
        {renderTrend(view.data)}
        {renderIssues(view.data)}
        {section(t('writing.history.listTitle'))}
      </View>
    );
  };

  const renderEmpty = () => {
    if (view.kind === 'loading') return <LearningStateView kind="loading" />;
    if (view.kind === 'error') {
      return (
        <View testID="writing-submitted-error">
          <LearningStateView kind={view.errorKind} onRetry={vm.retry} offlineBody={t('writing.history.offlineBody')} />
        </View>
      );
    }
    if (view.kind === 'empty') {
      return (
        <View style={styles.empty} testID="writing-submitted-empty">
          <Mascot pose="reassure" width={100} />
          <Text style={[theme.typeScale.h3, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
            {t('writing.history.emptyTitle')}
          </Text>
          <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('writing.history.emptyBody')}</Text>
          {/* Button không phải fullWidth tự canh trái (alignSelf); bọc View để canh giữa như chữ phía trên. */}
          <View>
            <Button label={t('writing.history.toPrompts')} variant="secondary" onPress={onShowPrompts} testID="writing-submitted-to-prompts" />
          </View>
        </View>
      );
    }
    return null;
  };

  const renderFooter = () => {
    if (vm.more === 'loading') {
      return <ActivityIndicator style={styles.more} color={theme.colors.textBrand} testID="writing-submitted-more-loading" />;
    }
    if (vm.more === 'failed') {
      return (
        <InlineAlert
          tone="warn"
          message={t('writing.history.loadMoreFailed')}
          action={<Button size="sm" variant="ghost" label={t('common.retry')} onPress={() => void vm.loadMore()} />}
          testID="writing-submitted-more-failed"
        />
      );
    }
    return null;
  };

  return (
    <FlatList
      data={view.kind === 'list' ? view.data.items : []}
      keyExtractor={(x) => x.submissionId}
      renderItem={({ item }) => <SubmissionRow item={item} onPress={() => onOpen(item)} testID={`writing-submitted-${item.submissionId}`} />}
      ListHeaderComponent={renderHeader() ?? undefined}
      ListEmptyComponent={renderEmpty() ?? undefined}
      ListFooterComponent={renderFooter() ?? undefined}
      onEndReached={() => {
        if (shouldLoadMore(view.kind, vm.hasMore, vm.more)) void vm.loadMore();
      }}
      onEndReachedThreshold={0.4}
      // Lề âm + đệm bằng lề màn: bóng của thẻ sát mép không bị cắt.
      contentContainerStyle={[
        styles.list,
        // Cuộn xuống dưới thanh điều hướng Android; cuối danh sách chừa safe area.
        { paddingHorizontal: theme.spacing.screenGutter, paddingTop: theme.spacing.xs, paddingBottom: insets.bottom + theme.spacing.lg },
      ]}
      style={[styles.flex, { marginHorizontal: -theme.spacing.screenGutter }]}
      testID="writing-submitted"
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: 12, flexGrow: 1 },
  header: { gap: 20 },
  top: { paddingBottom: 8 },
  card: { padding: 16, gap: 8 },
  averageRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 4 },
  barCol: { flex: 1, alignItems: 'center', gap: 4 },
  barTrack: { alignSelf: 'stretch', justifyContent: 'flex-end', overflow: 'hidden' },
  issueRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  issueChip: { alignSelf: 'center' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  more: { paddingVertical: 12 },
});
