import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { UIIcon } from "../icons";
import { useTheme } from "../theme";
import { pad2, stepHour, stepMinute } from "./timeStep";

export interface TimePickerSheetProps {
  visible: boolean;
  title: string;
  /** HH:mm hiện tại. */
  value: string;
  confirmLabel: string;
  cancelLabel: string;
  hourLabel: string;
  minuteLabel: string;
  onConfirm: (value: string) => void;
  onClose: () => void;
  testID?: string;
}

function parse(value: string): [number, number] {
  const [h = NaN, m = NaN] = value.split(":").map(Number);
  return [Number.isFinite(h) ? h : 20, Number.isFinite(m) ? m : 0];
}

/**
 * Chọn giờ (HH:mm) trong BottomSheet: hai cột giờ và phút, mỗi cột có nút tăng giảm (phút theo bước 5).
 * Dựng từ thành phần có sẵn, không thêm thư viện native.
 */
export function TimePickerSheet(props: TimePickerSheetProps) {
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose}>
      {/* Mỗi lần mở dựng lại phần thân nên giờ/phút luôn bắt đầu từ `value`. */}
      {props.visible ? <TimePickerBody {...props} /> : null}
    </BottomSheet>
  );
}

function TimePickerBody({
  title,
  value,
  confirmLabel,
  cancelLabel,
  hourLabel,
  minuteLabel,
  onConfirm,
  onClose,
  testID,
}: TimePickerSheetProps) {
  const theme = useTheme();
  const [hour, setHour] = useState(() => parse(value)[0]);
  const [minute, setMinute] = useState(() => parse(value)[1]);

  const column = (
    label: string,
    shown: number,
    onStep: (delta: 1 | -1) => void,
    id: string,
  ) => (
    <View style={styles.column}>
      <Pressable
        onPress={() => onStep(1)}
        accessibilityRole="button"
        accessibilityLabel={`${label} +`}
        testID={`${id}-up`}
        style={styles.step}
      >
        <UIIcon name="CaretUp" size={24} color={theme.colors.textBrand} />
      </Pressable>
      <Text
        style={[theme.typeScale.display, { color: theme.colors.textPrimary }]}
        accessibilityLabel={`${label} ${pad2(shown)}`}
        testID={`${id}-value`}
      >
        {pad2(shown)}
      </Text>
      <Pressable
        onPress={() => onStep(-1)}
        accessibilityRole="button"
        accessibilityLabel={`${label} -`}
        testID={`${id}-down`}
        style={styles.step}
      >
        <UIIcon name="CaretDown" size={24} color={theme.colors.textBrand} />
      </Pressable>
    </View>
  );

  return (
    <View style={styles.body} testID={testID}>
      <Text
        style={[
          theme.typeScale.h2,
          styles.title,
          { color: theme.colors.textPrimary },
        ]}
        accessibilityRole="header"
      >
        {title}
      </Text>
      <View style={styles.row}>
        {column(
          hourLabel,
          hour,
          (d) => setHour((h) => stepHour(h, d)),
          "time-hour",
        )}
        <Text
          style={[
            theme.typeScale.display,
            { color: theme.colors.textSecondary },
          ]}
        >
          :
        </Text>
        {column(
          minuteLabel,
          minute,
          (d) => setMinute((m) => stepMinute(m, d)),
          "time-minute",
        )}
      </View>
      <Button
        label={confirmLabel}
        fullWidth
        onPress={() => onConfirm(`${pad2(hour)}:${pad2(minute)}`)}
        testID="time-confirm"
      />
      <Button
        label={cancelLabel}
        fullWidth
        variant="ghost"
        onPress={onClose}
        testID="time-cancel"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingTop: 8, paddingBottom: 16 },
  title: { textAlign: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
  },
  column: { alignItems: "center", gap: 4, minWidth: 80 },
  step: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});
