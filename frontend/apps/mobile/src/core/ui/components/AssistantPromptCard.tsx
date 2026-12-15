import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from './Button';
import { ChatBubble } from './ChatBubble';
import { Mascot, type MascotPose } from './Mascot';

export interface AssistantPromptCardProps {
  /** Lời thoại trong bong bóng. */
  message: string;
  /** Tên người nói (vd. "Thỏ PELA"); chỉ hiện khi ẩn mascot, để vẫn biết ai đang nói. */
  speaker?: string;
  pose: MascotPose;
  /**
   * Mỗi màn chỉ một mascot (Figma Thỏ PELA 456:1344): khi màn đang có mascot khác (trạng thái rỗng/lỗi) thì tắt,
   * thẻ chỉ còn bong bóng và nút.
   */
  showMascot?: boolean;
  actionLabel: string;
  onAction: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Liên kết phụ dưới nút chính (vd. "Viết tự do"); vẫn bấm được khi nút chính tắt. */
  secondaryLabel?: string;
  onSecondary?: () => void;
  testID?: string;
}

/** Bề rộng Thỏ trong thẻ (Figma dialog có mascot 690:29894 dùng 104 trong khung 342; thẻ trong trang nhỏ hơn). */
const MASCOT_WIDTH = 76;

/**
 * Thẻ trợ lý: Thỏ PELA bên trái, bong bóng thoại bên phải, nút chính bên dưới, tuỳ chọn liên kết phụ; khoảng cách 12 theo dialog có mascot (690:29894).
 * Không có khung (nền, bo góc, bóng): Thỏ và bong bóng đứng thẳng trên nền trang.
 */
export function AssistantPromptCard({
  message,
  speaker,
  pose,
  showMascot = true,
  actionLabel,
  onAction,
  loading = false,
  disabled = false,
  secondaryLabel,
  onSecondary,
  testID,
}: AssistantPromptCardProps) {
  return (
    <View testID={testID} style={styles.root}>
      <View style={styles.row}>
        {showMascot ? <Mascot pose={pose} width={MASCOT_WIDTH} testID={testID ? `${testID}-mascot` : undefined} /> : null}
        <View style={styles.bubble}>
          <ChatBubble message={message} speaker={showMascot ? undefined : speaker} testID={testID ? `${testID}-bubble` : undefined} />
        </View>
      </View>
      <Button
        label={actionLabel}
        fullWidth
        loading={loading}
        disabled={disabled}
        onPress={onAction}
        testID={testID ? `${testID}-action` : undefined}
      />
      {secondaryLabel && onSecondary ? (
        <Button
          label={secondaryLabel}
          variant="ghost"
          fullWidth
          onPress={onSecondary}
          testID={testID ? `${testID}-secondary` : undefined}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bubble: { flex: 1, alignItems: 'flex-start' },
});
