import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ChatBubble, IconButton, Mascot, ProgressBar } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { OnboardingStackParamList } from '../../../app/navigation/types';
import { SURVEY_STEP_COUNT } from '../application/survey';
import { SurveyQuestion } from './SurveyQuestion';
import { useSurveyViewModel } from './useSurveyViewModel';

/**
 * 09.1–09.5 Khảo sát định hướng (Figma 703:29912, 700:36609, 703:30438, 703:30690, 703:30807).
 * Thanh trên (← · tiến độ · n/5) và nút dưới cố định, phần giữa cuộn. Câu 1 không có ←.
 */
export function SurveyScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<NativeStackNavigationProp<OnboardingStackParamList>>();
  const vm = useSurveyViewModel((answers) => nav.navigate('SurveyAnalyzing', { answers }));
  const { draft, step } = vm;
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // Ô "Khác" nằm cuối danh sách: khi bàn phím mở (vùng cuộn co lại), cuộn xuống để ô không bị nút che.
  const revealOther = () => requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  // Bàn phím mở (chỉ có ở ô "Khác"): ẩn nút dưới để vùng cuộn đủ chỗ cho ô nhập, kể cả cỡ chữ lớn.
  // Đóng bàn phím (Xong/Back) thì nút hiện lại.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardOpen(true);
      revealOther();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // Sang câu khác thì về đầu vùng cuộn.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  // Back Android lùi một câu; ở câu 1 để hệ thống xử lý (thoát app).
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => vm.back());
      return () => sub.remove();
    }, [vm]),
  );

  if (vm.restoring) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.bgCanvas }]}>
        <ActivityIndicator color={theme.colors.bgPrimary} accessibilityLabel={t('common.loading')} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, backgroundColor: theme.colors.bgCanvas, paddingTop: insets.top }}
    >
      <View style={[styles.topBar, { paddingHorizontal: theme.spacing.screenGutter }]}>
        {step > 0 ? (
          <IconButton
            variant="ghost"
            size="md"
            accessibilityLabel={t('onboarding.survey.previous')}
            onPress={() => vm.back()}
            renderIcon={(color, size) => <UIIcon name="ArrowLeft" size={size} color={color} />}
            testID="survey-back"
          />
        ) : null}
        <View style={styles.progress}>
          <ProgressBar progress={(step + 1) / SURVEY_STEP_COUNT} testID="survey-progress" />
        </View>
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textTertiary }]} accessibilityLabel={t('onboarding.survey.progressA11y', { current: step + 1, total: SURVEY_STEP_COUNT })}>
          {t('onboarding.survey.progress', { current: step + 1, total: SURVEY_STEP_COUNT })}
        </Text>
      </View>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, { paddingHorizontal: theme.spacing.screenGutter }]}
        keyboardShouldPersistTaps="handled"
      >
        {step === 0 ? (
          <View style={styles.greeting}>
            <View style={styles.bubble}>
              <ChatBubble message={t('onboarding.survey.greeting')} tail="bottom-right" size="sm" />
            </View>
            <Mascot pose="wave" />
          </View>
        ) : null}
        <SurveyQuestion question={step} current={step + 1} total={SURVEY_STEP_COUNT} draft={draft} vm={vm} />
      </ScrollView>
      {keyboardOpen ? null : (
      <View style={[styles.footer, { paddingHorizontal: theme.spacing.screenGutter, paddingBottom: insets.bottom + theme.spacing.md }]}>
        <Button
          label={step === 4 ? t('onboarding.survey.finish') : t('onboarding.survey.next')}
          size="lg"
          fullWidth
          disabled={!vm.canNext}
          onPress={vm.next}
          testID="survey-next"
        />
      </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingTop: 4, paddingBottom: 8 },
  progress: { flex: 1 },
  content: { gap: 16, paddingTop: 4, paddingBottom: 24 },
  greeting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  bubble: { flexShrink: 1 },
  footer: { paddingTop: 8 },
});
