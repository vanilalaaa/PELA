import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip } from '../../../core/ui/components';
import type { ChipTone } from '../../../core/ui/components';
import { formatDayMonth } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import { scoreBand, scoreOutOfTen, submissionTitle } from '../application';
import type { HistoryItem } from '../application';
import { PromptSourceChip } from './PromptSourceChip';

const BAND_TONE: Record<ReturnType<typeof scoreBand>, ChipTone> = { needsWork: 'coral', fair: 'sky', good: 'mint' };

/** Một bài đã nộp (Hub "Bài đã nộp gần đây", Lịch sử FLOW-20): tên đề, ngày nộp, điểm /10 hoặc trạng thái chấm. */
export function SubmissionRow({ item, onPress, testID }: { item: HistoryItem; onPress: () => void; testID?: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const graded = item.status === 'graded' && item.score != null;
  const chip = graded
    ? { label: scoreOutOfTen(item.score ?? 0), tone: BAND_TONE[scoreBand(item.starsEarned ?? 0)] }
    : item.status === 'failed'
      ? { label: t('writing.status.failed'), tone: 'coral' as const }
      : item.status === 'retry_queued'
        ? { label: t('writing.status.retryQueued'), tone: 'amber' as const }
        : { label: t('writing.status.pending'), tone: 'sky' as const };
  const date = item.submittedAt ? formatDayMonth(new Date(item.submittedAt), i18n.language) : null;
  const title = submissionTitle({ ...item, text: item.excerpt }) ?? t('writing.hub.freeformTitle');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, date ? t('writing.hub.submittedOn', { date }) : null, chip.label].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={testID}
    >
      <View style={styles.flex}>
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.meta}>
          {date ? <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{t('writing.hub.submittedOn', { date })}</Text> : null}
          <PromptSourceChip source={item.promptSource} />
        </View>
      </View>
      <Chip label={chip.label} tone={chip.tone} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 44 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  pressed: { opacity: 0.85 },
});
