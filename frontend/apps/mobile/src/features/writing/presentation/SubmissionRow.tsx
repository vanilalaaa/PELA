import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, StarRating } from '../../../core/ui/components';
import type { ChipTone } from '../../../core/ui/components';
import { formatDayMonth } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import { scoreBand, scoreOutOfTen, submissionTitle } from '../application';
import type { HistoryItem } from '../application';
import { PromptSourceChip } from './PromptSourceChip';

const BAND_TONE: Record<ReturnType<typeof scoreBand>, ChipTone> = { needsWork: 'coral', fair: 'sky', good: 'mint' };

/**
 * Một bài đã nộp ở tab "Bài đã nộp" (FLOW-20): tên đề hoặc tiêu đề bài tự do, chip nguồn đề, ngày nộp; đã chấm thì
 * điểm /10 và sao, chưa chấm thì trạng thái (Đang chấm / Chờ chấm lại / Chưa chấm được).
 */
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
  const stars = item.starsEarned ?? 0;
  const date = item.submittedAt ? formatDayMonth(new Date(item.submittedAt), i18n.language) : null;
  const title = submissionTitle({ ...item, text: item.excerpt }) ?? t('writing.hub.freeformTitle');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        date ? t('writing.hub.submittedOn', { date }) : null,
        chip.label,
        graded ? t('writing.result.starsA11y', { count: stars }) : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.row,
        theme.elevation.sm,
        { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer },
        pressed && styles.pressed,
      ]}
      testID={testID}
    >
      <View style={styles.flex}>
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        <View style={styles.meta}>
          {date ? <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{t('writing.hub.submittedOn', { date })}</Text> : null}
          <PromptSourceChip source={item.promptSource} />
        </View>
      </View>
      <View style={styles.side}>
        <Chip label={chip.label} tone={chip.tone} />
        {graded ? <StarRating value={stars} size={14} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 44 },
  side: { alignItems: 'flex-end', gap: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  pressed: { opacity: 0.85 },
});
