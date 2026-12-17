import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Avatar, type AvatarTone } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import { dialogueSummary } from '../application';
import type { ListeningTranscriptLine } from '../application';

// Người nói đầu tiên xanh, người thứ hai vàng (Figma 765:41533); thêm người thì xoay vòng.
const SPEAKER_TONES: readonly AvatarTone[] = ['blue', 'amber', 'mint', 'coral', 'lilac'];

export interface ListeningTranscriptPanelProps {
  lines: readonly ListeningTranscriptLine[];
  /** Chỉ số câu làm căn cứ cho đáp án (được tô); null thì không tô. */
  evidenceLine?: number | null;
}

/**
 * Bảng lời thoại (Figma 765:41533): nền trắng, bo 20, bóng sm, px 14 py 12, gap 12. Mỗi lượt lời: Avatar 32, tên người nói
 * (caption-bold), câu tiếng Anh nghiêng, bản dịch tiếng Việt ngay dưới. Câu căn cứ: nền blue-50 bo 6, chữ blue-700 đậm,
 * không nghiêng. Bảng chỉ mở được sau khi đã trả lời (Listening.Answer.Explain).
 */
export function ListeningTranscriptPanel({ lines, evidenceLine = null }: ListeningTranscriptPanelProps) {
  const theme = useTheme();
  const speakers = dialogueSummary(lines)?.speakers ?? [];
  return (
    <View style={[styles.panel, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]} testID="listening-transcript">
      {lines.map((line, i) => (
        <View key={`${i}-${line.speaker}`} style={styles.line} accessible testID={`listening-transcript-line-${i}`}>
          <Avatar name={line.speaker} tone={SPEAKER_TONES[speakers.indexOf(line.speaker) % SPEAKER_TONES.length]} size={32} />
          <View style={styles.text}>
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]}>{line.speaker}</Text>
            {i === evidenceLine ? (
              <View style={[styles.evidence, { backgroundColor: theme.colors.bgPrimarySubtle }]} testID="listening-evidence-line">
                <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textLink }]}>{line.en}</Text>
              </View>
            ) : (
              <Text style={[theme.typeScale.bodyBold, styles.en, { color: theme.colors.textPrimary }]}>{line.en}</Text>
            )}
            <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{line.vi}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  text: { flex: 1, gap: 2 },
  en: { fontStyle: 'italic' },
  evidence: { borderRadius: 6, paddingHorizontal: 4 },
});
