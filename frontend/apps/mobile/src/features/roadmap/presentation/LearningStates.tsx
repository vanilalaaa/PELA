import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, InlineAlert, Mascot } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import type { LoadError } from '../../../core/application/snapshot';

/**
 * Trạng thái chung của Home và Roadmap khi chưa có dữ liệu (GAP-12): đang tải, offline lần đầu, lỗi, rỗng.
 * Có dữ liệu (kể cả ảnh chụp cũ) thì màn hiển thị dữ liệu, không dùng khối này.
 */
export function LearningStateView({
  kind,
  onRetry,
  retrying = false,
  offlineBody,
  errorBody,
  emptyTitle,
  emptyBody,
  loadingLabel,
}: {
  kind: 'loading' | 'empty' | LoadError;
  onRetry?: () => void;
  retrying?: boolean;
  /** Chữ riêng cho trạng thái offline (mặc định nói về lộ trình). */
  offlineBody?: string;
  /** Chữ riêng cho trạng thái lỗi (thay câu lỗi chung), vd. bài học chưa mở. */
  errorBody?: string;
  /** Chữ riêng cho trạng thái rỗng (mặc định nói về lộ trình), vd. cấp chưa có bài nghe. */
  emptyTitle?: string;
  emptyBody?: string;
  /** Nhãn đọc màn hình khi đang tải (mặc định "Đang tải"); vd. "Đang tải lộ trình", "Đang nộp bài". */
  loadingLabel?: string;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (kind === 'loading') {
    return (
      <View style={styles.box} accessible accessibilityLabel={loadingLabel ?? t('common.loading')} testID="learning-loading">
        <ActivityIndicator color={theme.colors.bgPrimary} />
      </View>
    );
  }
  const title =
    kind === 'empty' ? (emptyTitle ?? t('learning.state.emptyTitle')) : kind === 'offline' ? t('learning.state.offlineTitle') : t('learning.state.errorTitle');
  const body =
    kind === 'empty'
      ? (emptyBody ?? t('learning.state.emptyBody'))
      : kind === 'offline'
        ? (offlineBody ?? t('learning.state.offlineBody'))
        : (errorBody ?? (kind === 'network' ? t('learning.state.errorNetwork') : t('learning.state.errorUnknown')));
  return (
    <View style={styles.box} testID={`learning-${kind}`}>
      <Mascot pose={kind === 'empty' ? 'reassure' : 'comfort'} width={100} />
      <Text style={[theme.typeScale.h3, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{body}</Text>
      {kind !== 'empty' && onRetry ? (
        <View style={styles.action}>
          <Button label={t('common.retry')} variant="secondary" loading={retrying} onPress={onRetry} testID="learning-retry" />
        </View>
      ) : null}
    </View>
  );
}

/** Đang hiện ảnh chụp cũ (offline hoặc làm mới lỗi). */
export function StaleNotice({ onRetry, online }: { onRetry: () => void; online: boolean }) {
  const { t } = useTranslation();
  return (
    <InlineAlert
      tone="info"
      message={t(online ? 'learning.state.staleError' : 'learning.state.stale')}
      action={online ? <Button size="sm" variant="ghost" label={t('common.retry')} onPress={onRetry} /> : undefined}
      testID="learning-stale"
    />
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 40, alignSelf: 'stretch' },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  action: { alignSelf: 'center' },
});
