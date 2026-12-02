import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, ProgressBar } from '../../../core/ui/components';
import { PelaIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { formatMmSs } from '../../../core/application/countdown';

/**
 * Phần dùng chung của các bài thi (Placement 12, Level-Up 47c, Final Test): câu có ô trống, chip đồng hồ, thanh
 * điểm có vạch ngưỡng. Tách khỏi từng feature để không feature nào import presentation của feature khác.
 */
const BLANK = '___';

/** Câu có `___` hiện thành ô trống gạch chân (Figma 12, 47c); câu không có ô trống hiện tiêu đề lớn. */
export function QuestionText({ text, blankA11y }: { text: string; blankA11y: string }) {
  const theme = useTheme();
  if (!text.includes(BLANK)) {
    return <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]}>{text}</Text>;
  }
  const [before, after] = text.split(BLANK);
  return (
    <Text style={[theme.typeScale.bodyLg, styles.italic, { color: theme.colors.textPrimary }]} accessibilityLabel={text.replace(BLANK, blankA11y)}>
      {'“'}
      {before}
      <Text style={{ color: theme.colors.bgPrimary }}>{' _______ '}</Text>
      {after}
      {'”'}
    </Text>
  );
}

/**
 * Chip đồng hồ mm:ss. Không là live region (TalkBack không đọc mỗi giây); mốc còn 1 phút và hết giờ do màn
 * announce riêng. Còn ≤ 60 giây hoặc đã khoá: tone coral.
 */
export function TimerChip({ remainingMs, warning, a11yLabel, testID }: { remainingMs: number; warning: boolean; a11yLabel: string; testID?: string }) {
  return (
    <View accessible accessibilityLabel={a11yLabel}>
      <Chip
        label={formatMmSs(remainingMs)}
        tone={warning ? 'coral' : 'sky'}
        size="md"
        renderIcon={() => <PelaIcon name="Timer" size={16} />}
        testID={testID}
      />
    </View>
  );
}

/** Thanh điểm có vạch ngưỡng đạt (26b Final Test, 47d Level-Up trượt). Ngưỡng lấy từ server. */
export function ScoreThresholdBar({ score, passPercent }: { score: number; passPercent: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={styles.scoreWrap} accessible accessibilityLabel={t('practice.score.a11y', { score, pass: passPercent })}>
      <View style={[styles.markerLabel, { left: `${passPercent}%` }]}>
        <Text style={[theme.typeScale.captionBold, { color: theme.colors.textPrimary }]}>{t('practice.score.need', { percent: passPercent })}</Text>
      </View>
      <View style={styles.barRow}>
        <ProgressBar progress={score / 100} />
        <View style={[styles.marker, { left: `${passPercent}%`, backgroundColor: theme.colors.textPrimary }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  italic: { fontStyle: 'italic' },
  scoreWrap: { paddingTop: 22 },
  barRow: { justifyContent: 'center' },
  marker: { position: 'absolute', width: 2, height: 22, marginLeft: -1, borderRadius: 1 },
  markerLabel: { position: 'absolute', top: 0, transform: [{ translateX: -30 }] },
});
