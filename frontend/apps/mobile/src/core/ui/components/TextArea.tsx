import React, { useContext, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../theme';
import { KeyboardRevealContext } from './keyboardReveal';

export interface TextAreaProps extends Omit<TextInputProps, 'style' | 'editable' | 'multiline'> {
  /** Chữ bộ đếm ở góc dưới phải (vd. "52/100 từ"). */
  counter?: string;
  /** Vượt giới hạn: viền coral và bộ đếm màu cảnh báo (Figma OverLimit). */
  invalid?: boolean;
  disabled?: boolean;
  /** Chiều cao tối thiểu của vùng gõ; ô tự giãn theo nội dung. */
  minHeight?: number;
}

/**
 * Ô soạn bài nhiều dòng (Figma 40 WritingTextarea): nền trắng, bo 20, viền 2px; Focused viền blue-300 + ring-focus;
 * OverLimit viền coral-500, bộ đếm coral-700; chữ body-reading; bộ đếm caption-bold góc dưới phải.
 */
export function TextArea({ counter, invalid = false, disabled = false, minHeight = 200, onFocus, onBlur, ...rest }: TextAreaProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const revealInput = useContext(KeyboardRevealContext);
  const borderColor = invalid ? theme.colors.borderError : focused ? theme.colors.borderAccent : theme.colors.borderDefault;
  const ring = invalid ? theme.rings.error : focused ? theme.rings.focus : null;
  const radius = theme.radii.answer;

  return (
    <View>
      {ring ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -ring.width,
            left: -ring.width,
            right: -ring.width,
            bottom: -ring.width,
            borderWidth: ring.width,
            borderColor: ring.color,
            borderRadius: radius + ring.width,
          }}
        />
      ) : null}
      <View
        style={[
          styles.box,
          {
            borderColor,
            borderRadius: radius,
            backgroundColor: disabled ? theme.componentColors.field.bgDisabled : theme.componentColors.field.bg,
            padding: theme.spacing.md,
            gap: theme.spacing.sm,
          },
        ]}
      >
        <TextInput
          {...rest}
          multiline
          editable={!disabled}
          accessibilityState={{ disabled }}
          onFocus={(e) => {
            setFocused(true);
            revealInput?.();
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          placeholderTextColor={theme.colors.textDisabled}
          selectionColor={theme.componentColors.field.caret}
          style={[
            styles.input,
            theme.typeScale.bodyReading,
            { minHeight, color: disabled ? theme.colors.textDisabled : theme.colors.textPrimary },
          ]}
        />
        {counter ? (
          <Text
            style={[styles.counter, theme.typeScale.captionBold, { color: invalid ? theme.colors.warnFg : theme.colors.textTertiary }]}
            accessibilityLiveRegion="polite"
          >
            {counter}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 2 },
  // Bỏ padding mặc định của TextInput trên Android; chữ bắt đầu từ góc trên.
  input: { paddingVertical: 0, paddingHorizontal: 0, textAlignVertical: 'top' },
  // Chiếm cả hàng và canh phải: co theo nội dung thì Android đo thiếu chữ đậm và cắt chữ cuối.
  counter: { alignSelf: 'stretch', textAlign: 'right' },
});
