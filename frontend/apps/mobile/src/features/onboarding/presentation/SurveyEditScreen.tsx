import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useNavigation, type NavigationAction } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ConfirmDialog, IconButton, InlineAlert, ProgressBar, Screen, ScreenHeader } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { SurveyQuestion } from './SurveyQuestion';
import { useSurveyEditViewModel } from './useSurveyEditViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Hồ sơ học tập (UC-02, Onboarding.Profile.Store; GAP-151): sửa vai trò, mục tiêu, chủ đề yêu thích và thời gian học mỗi ngày,
 * dùng lại câu của 09 Khảo sát. Thanh trên (← · tiến độ · n/N), nút dưới "Tiếp tục", câu cuối "Lưu". Rời màn khi đã sửa thì
 * hỏi "Bỏ thay đổi?". Lưu xong về Cài đặt với thông báo "Đã lưu".
 */
export function SurveyEditScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const savedRef = useRef(false);
  const vm = useSurveyEditViewModel(() => {
    savedRef.current = true;
    nav.popTo('Settings', { notice: 'learningProfileSaved' });
  });
  const editedRef = useRef(vm.edited);
  useEffect(() => {
    editedRef.current = vm.edited;
  }, [vm.edited]);
  const [pendingLeave, setPendingLeave] = useState<NavigationAction | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Rời màn khi đã sửa mà chưa lưu → hỏi bỏ thay đổi (nút ←, Back Android, vuốt về).
  useEffect(
    () =>
      nav.addListener('beforeRemove', (e) => {
        if (savedRef.current || !editedRef.current) return;
        e.preventDefault();
        setPendingLeave(e.data.action);
      }),
    [nav],
  );

  // Back Android lùi một câu; ở câu đầu để điều hướng xử lý (beforeRemove hỏi nếu đã sửa).
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => vm.back());
      return () => sub.remove();
    }, [vm]),
  );

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardOpen(true);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [vm.question]);

  const leaveOrBack = () => {
    if (!vm.back()) nav.goBack();
  };

  if (vm.status !== 'ready') {
    return (
      <Screen>
        <ScreenHeader onBack={() => nav.goBack()} backLabel={t('common.back')} title={t('learningProfile.title')} inset testID="survey-edit-back" />
        <LearningStateView kind={vm.status} onRetry={vm.retry} offlineBody={t('learningProfile.offlineBody')} />
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.colors.bgCanvas, paddingTop: insets.top }}>
      <View style={[styles.topBar, { paddingHorizontal: theme.spacing.screenGutter }]}>
        <IconButton
          variant="ghost"
          size="md"
          accessibilityLabel={vm.current > 1 ? t('onboarding.survey.previous') : t('common.back')}
          onPress={leaveOrBack}
          disabled={vm.saving}
          renderIcon={(color, size) => <UIIcon name="ArrowLeft" size={size} color={color} />}
          testID="survey-edit-back"
        />
        <View style={styles.progress}>
          <ProgressBar progress={vm.current / vm.total} testID="survey-edit-progress" />
        </View>
        <Text
          style={[theme.typeScale.bodyStrong, { color: theme.colors.textTertiary }]}
          accessibilityLabel={t('onboarding.survey.progressA11y', { current: vm.current, total: vm.total })}
        >
          {t('onboarding.survey.progress', { current: vm.current, total: vm.total })}
        </Text>
      </View>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, { paddingHorizontal: theme.spacing.screenGutter }]}
        keyboardShouldPersistTaps="handled"
      >
        {vm.current === 1 ? (
          <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('learningProfile.intro')}</Text>
        ) : null}
        <SurveyQuestion question={vm.question} current={vm.current} total={vm.total} draft={vm.draft} vm={vm} />
      </ScrollView>
      {keyboardOpen ? null : (
        <View style={[styles.footer, { paddingHorizontal: theme.spacing.screenGutter, paddingBottom: insets.bottom + theme.spacing.md }]}>
          {vm.saveFailed ? (
            <InlineAlert message={vm.offline ? t('learningProfile.saveOffline') : t('learningProfile.saveFailed')} testID="survey-edit-error" />
          ) : null}
          <Button
            label={vm.isLast ? t('learningProfile.save') : t('onboarding.survey.next')}
            size="lg"
            fullWidth
            loading={vm.saving}
            disabled={!vm.canNext}
            onPress={vm.next}
            testID="survey-edit-next"
          />
        </View>
      )}
      <ConfirmDialog
        visible={pendingLeave !== null}
        title={t('editProfile.discardTitle')}
        message={t('editProfile.discardMessage')}
        cancelLabel={t('editProfile.keepEditing')}
        confirmLabel={t('editProfile.discard')}
        destructive
        renderIcon={(c, sz) => <UIIcon name="Trash" size={sz} color={c} />}
        onCancel={() => setPendingLeave(null)}
        onConfirm={() => {
          const action = pendingLeave;
          setPendingLeave(null);
          editedRef.current = false;
          if (action) nav.dispatch(action);
        }}
        testID="survey-edit-discard"
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingTop: 4, paddingBottom: 8 },
  progress: { flex: 1 },
  content: { gap: 16, paddingTop: 4, paddingBottom: 24 },
  footer: { paddingTop: 8, gap: 10 },
});
