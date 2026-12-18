import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';

export type InlineBlankState = 'empty' | 'filled' | 'correct' | 'wrong';

export interface InlineBlankProps {
  /** Từ đã điền; bỏ trống khi state='empty'. */
  value?: string;
  state?: InlineBlankState;
  testID?: string;
}

/**
 * Chỗ trống trong câu (Figma 38c): cao 42, rộng tối thiểu 100, bo 12. Trống: viền nét đứt primary. Đã điền: viền
 * liền primary. Đúng/sai hiện sau khi kiểm tra theo kết quả server hoặc đáp án trong bài (BR-23 ở màn gọi).
 */
export function InlineBlank({ value, state = 'empty', testID }: InlineBlankProps) {
  const theme = useTheme();
  const a = theme.componentColors.answer;
  const palette =
    state === 'correct'
      ? { bg: a.correct.bg, border: a.correct.border, fg: a.correct.fg }
      : state === 'wrong'
        ? { bg: a.wrong.bg, border: a.wrong.border, fg: a.wrong.fg }
        : state === 'filled'
          ? { bg: theme.colors.bgPrimarySubtle, border: theme.colors.bgPrimary, fg: theme.colors.textBrand }
          : { bg: 'transparent', border: theme.colors.bgPrimary, fg: theme.colors.textBrand };
  return (
    <View
      testID={testID}
      style={[styles.box, { backgroundColor: palette.bg, borderColor: palette.border, borderStyle: state === 'empty' ? 'dashed' : 'solid' }]}
    >
      <Text style={[theme.typeScale.bodyStrong, { color: palette.fg }]}>{value ?? ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minWidth: 100, height: 42, borderRadius: 12, borderWidth: 2, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
});
