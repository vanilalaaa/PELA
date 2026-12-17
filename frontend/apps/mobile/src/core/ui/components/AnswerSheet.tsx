import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UIIcon } from '../icons';
import { useTheme } from '../theme';
import { Button } from './Button';
import { ChatBubble, type ChatBubbleTone } from './ChatBubble';
import { Mascot } from './Mascot';

// Lề sheet 40 + chip (đệm 24, viền 4, biểu tượng 16, khoảng 6): giới hạn chữ để đáp án dài tự xuống dòng.
// Không dùng flexShrink vì Android đo thiếu chữ đậm và ngắt dòng sớm trong chip.
const CHIP_CHROME = 90;
// Đáp án ngắn luôn nằm một dòng (Android đo thiếu chữ đậm nên tự ngắt dòng dù còn đủ chỗ).
const SHORT_ANSWER = 28;
// Chừa thanh trên cùng (nút đóng, tiến độ) khi bảng cao tối đa.
const TOP_BAR = 64;

export interface AnswerSheetProps {
  correct: boolean;
  /** Lời của Thỏ PELA (i18n). */
  message: string;
  /** Đáp án đúng, chỉ truyền khi trả lời sai. */
  answer?: { label: string; value: string };
  explanation?: { label: string; text: string };
  /** Dòng hiện khi thu gọn; bỏ trống thì chỉ còn tay cầm và nút. */
  summary?: { label: string; value?: string };
  /** Mở ở dạng thu gọn (DevUiKit). */
  defaultCollapsed?: boolean;
  /** Nội dung thêm dưới giải thích (vd. lời thoại bài nghe). */
  children?: React.ReactNode;
  bubbleTone?: ChatBubbleTone;
  /** Chiều cao tối đa của phần cuộn; bỏ trống thì bảng cao tới dưới thanh trên cùng. */
  scrollMaxHeight?: number;
  expandLabel: string;
  collapseLabel: string;
  continueLabel: string;
  continueLoading?: boolean;
  onContinue: () => void;
  /** Báo chiều cao bảng để màn chừa chỗ cuộn phía sau. */
  onHeightChange?: (height: number) => void;
  testID?: string;
  continueTestID?: string;
}

/**
 * Sheet đúng/sai (Figma AnswerExplanationSheet 584:14002): đáy màn, bo trên 28, tay cầm thu gọn. Sai: nền warn, Thỏ
 * Comfort, "Đáp án đúng" + chip, giải thích, nút Primary. Đúng: nền success, Thỏ Cheer, nút Success.
 */
export function AnswerSheet({
  correct,
  message,
  answer,
  explanation,
  summary,
  defaultCollapsed = false,
  children,
  bubbleTone = 'white',
  scrollMaxHeight,
  expandLabel,
  collapseLabel,
  continueLabel,
  continueLoading,
  onContinue,
  onHeightChange,
  testID,
  continueTestID,
}: AnswerSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const fg = correct ? theme.colors.successFg : theme.colors.warnFg;
  const toggle = () => setCollapsed((c) => !c);
  return (
    <View
      style={[
        styles.sheet,
        {
          backgroundColor: correct ? theme.colors.successBg : theme.colors.warnBg,
          borderTopLeftRadius: theme.radii.sheet,
          borderTopRightRadius: theme.radii.sheet,
          paddingBottom: insets.bottom + 16,
          maxHeight: height - insets.top - TOP_BAR,
        },
      ]}
      onLayout={(e) => onHeightChange?.(e.nativeEvent.layout.height)}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={collapsed ? expandLabel : collapseLabel}
        style={[styles.handle, collapsed && summary ? styles.handleCompact : null]}
        hitSlop={8}
      >
        <View style={[styles.handleBar, { backgroundColor: theme.colors.bgDisabled }]} />
        {collapsed && summary ? null : <UIIcon name={collapsed ? 'CaretUp' : 'CaretDown'} size={16} color={theme.colors.iconDefault} />}
      </Pressable>
      {collapsed && summary ? (
        <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={expandLabel} style={styles.summary} hitSlop={8}>
          <Text style={[theme.typeScale.bodyStrong, styles.flex, { color: fg }]} numberOfLines={1}>
            {summary.value ? `${summary.label} ${summary.value}` : summary.label}
          </Text>
          <UIIcon name="CaretUp" size={16} color={fg} />
        </Pressable>
      ) : null}
      {collapsed ? null : (
        <ScrollView style={[styles.scroll, scrollMaxHeight ? { maxHeight: scrollMaxHeight } : null]} contentContainerStyle={styles.content}>
          <View style={styles.mascotRow}>
            <Mascot pose={correct ? 'cheer' : 'comfort'} width={72} />
            {/* Figma: bong bóng trắng ôm theo chữ; bản sky của Lesson giữ như cũ. */}
            <View style={[styles.flex, bubbleTone === 'white' ? styles.hug : null]}>
              <ChatBubble message={message} size="sm" tone={bubbleTone} />
            </View>
          </View>
          {answer ? (
            <View style={styles.answerRow}>
              <Text style={[theme.typeScale.bodyStrong, styles.noShrink, { color: fg }]} numberOfLines={1} textBreakStrategy="simple">
                {answer.label}
              </Text>
              <View style={[styles.answerChip, { backgroundColor: theme.colors.successBg, borderColor: theme.colors.successAccent }]}>
                <UIIcon name="Check" size={16} color={theme.colors.successFg} />
                <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.successFg, maxWidth: width - CHIP_CHROME }]} textBreakStrategy="simple" numberOfLines={answer.value.length <= SHORT_ANSWER ? 1 : undefined}>
                  {answer.value}
                </Text>
              </View>
            </View>
          ) : null}
          {explanation ? (
            <Text style={[theme.typeScale.body, { color: fg }]}>
              <Text style={theme.typeScale.bodyStrong}>{explanation.label}</Text> {explanation.text}
            </Text>
          ) : null}
          {children}
        </ScrollView>
      )}
      <Button
        label={continueLabel}
        variant={correct ? 'success' : 'primary'}
        size="lg"
        fullWidth
        loading={continueLoading}
        onPress={onContinue}
        testID={continueTestID}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hug: { alignItems: 'flex-start' },
  noShrink: { flexShrink: 0 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 8, paddingHorizontal: 20, gap: 12 },
  handle: { alignItems: 'center', gap: 2, minHeight: 28 },
  handleCompact: { minHeight: 5 },
  handleBar: { width: 40, height: 5, borderRadius: 999 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 12, paddingBottom: 4 },
  mascotRow: { flexDirection: 'row', alignItems: 'center' },
  answerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6 },
  answerChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 2 },
});
