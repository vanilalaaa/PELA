import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar, type AvatarTone } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import { dialogueSummary } from '../application';
import type { ListeningTranscriptLine } from '../application';

// Người nói đầu tiên xanh, người thứ hai vàng (Figma 38b: Nam xanh, Linh vàng); thêm người thì xoay vòng.
const SPEAKER_TONES: readonly AvatarTone[] = ['blue', 'amber', 'mint', 'coral', 'lilac'];

export interface ListeningTranscriptPanelProps {
  lines: readonly ListeningTranscriptLine[];
}

/**
 * Bảng lời thoại (Figma 765:40906): nền trắng, bo 20, bóng sm, px 14 py 12, gap 12. Mỗi lượt lời: Avatar 32, tên người nói
 * (caption-bold), câu tiếng Anh nghiêng. Bản dịch tiếng Việt chỉ hiện khi chạm vào câu đó (theo yêu cầu, khác Figma luôn hiện).
 */
export function ListeningTranscriptPanel({ lines }: ListeningTranscriptPanelProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [shown, setShown] = useState<readonly number[]>([]);
  const speakers = dialogueSummary(lines)?.speakers ?? [];
  const toggle = (i: number) => setShown((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
  return (
    <View style={[styles.panel, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]} testID="listening-transcript">
      {lines.map((line, i) => {
        const open = shown.includes(i);
        return (
          <Pressable
            key={`${i}-${line.speaker}`}
            onPress={() => toggle(i)}
            accessibilityRole="button"
            accessibilityLabel={`${line.speaker}: ${line.en}`}
            accessibilityHint={t('listening.session.translationHint')}
            accessibilityState={{ expanded: open }}
            style={styles.line}
            testID={`listening-transcript-line-${i}`}
          >
            <Avatar name={line.speaker} tone={SPEAKER_TONES[speakers.indexOf(line.speaker) % SPEAKER_TONES.length]} size={32} />
            <View style={styles.text}>
              <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]}>{line.speaker}</Text>
              <Text style={[theme.typeScale.bodyBold, styles.en, { color: theme.colors.textPrimary }]}>{line.en}</Text>
              {open ? <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{line.vi}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  text: { flex: 1, gap: 2 },
  en: { fontStyle: 'italic' },
});
