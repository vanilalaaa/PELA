import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { CommonActions, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { PracticeStackParamList } from '../../../app/navigation/types';
import { Button, ConfirmDialog, InlineAlert, Input, Mascot, Screen, TextArea, Toast } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { formatDateTime } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import { TITLE_MAX, draftPromptSource, quotaLabel } from '../application';
import type { WritingError } from '../application';
import { PromptSourceChip } from './PromptSourceChip';
import { useWritingComposeViewModel } from './useWritingComposeViewModel';

type Nav = NativeStackNavigationProp<PracticeStackParamList>;

/**
 * 40 Soạn bài (UC-10) và 41b Hết lượt chấm (BR-29). Thêm so với Figma: thông báo đề có sẵn khi AI lỗi (BR-7), số từ
 * theo đề (FLOW-6), chặn nộp khi mất mạng và giữ nháp trên máy; nút "Bỏ nháp" dưới ô soạn khi nháp đã lưu (GAP-141).
 */
export function WritingComposeScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const params = useRoute<RouteProp<PracticeStackParamList, 'WritingCompose'>>().params ?? {};
  const vm = useWritingComposeViewModel(params);
  // Rời màn đang chờ người dùng xác nhận bỏ bài (nháp đã bị xóa, GAP-146).
  const [leaveAction, setLeaveAction] = useState<(() => void) | null>(null);
  // Đã lưu thành nháp mới (nút hoặc tự lưu khi vào nền) trong lúc hộp hỏi đang mở: không còn gì để hỏi.
  useEffect(() => {
    if (!vm.deleted) setLeaveAction(null);
  }, [vm.deleted]);

  // Rời màn hoặc app vào nền khi còn chữ chưa lưu: tự lưu nháp.
  const latest = useRef(vm);
  useEffect(() => {
    latest.current = vm;
  });
  useEffect(() => {
    let leaving = false;
    // Lưu xong mới rời màn: Hub đọc danh sách nháp ngay khi được focus nên phải thấy nháp mới.
    const off = nav.addListener('beforeRemove', (e) => {
      if (leaving) return;
      // Nháp đã bị xóa ở máy khác mà còn chữ: bản trên máy đã bỏ, rời màn không tự lưu (chỉ tự lưu khi app vào nền), nên hỏi
      // trước khi bỏ bài (GAP-146).
      if (latest.current.confirmLeaveDeleted) {
        e.preventDefault();
        setLeaveAction(() => () => {
          leaving = true;
          nav.dispatch(e.data.action);
        });
        return;
      }
      if (!latest.current.dirty) return;
      e.preventDefault();
      leaving = true;
      void latest.current.saveBeforeLeave().then((r) => {
        // Chưa lưu được (lỗi hoặc quá hạn): màn này đóng nên báo ở Hub phía trước.
        const state = nav.getState();
        const prev = state.routes[state.index - 1];
        if (r !== 'saved' && prev?.name === 'WritingHub') {
          nav.dispatch({ ...CommonActions.setParams({ notice: 'draftNotSaved' }), source: prev.key });
        }
        nav.dispatch(e.data.action);
      });
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') return latest.current.onForeground();
      if (latest.current.dirty) void latest.current.autoSave();
      // Nháp đã bị xóa mà còn chữ: tự lưu thành nháp mới để hệ thống tắt app cũng không mất bài (GAP-146).
      void latest.current.autoSaveDeleted();
    });
    return () => {
      off();
      sub.remove();
    };
  }, [nav]);

  // Nháp đã bị xóa ở máy khác: ẩn "Lưu nháp" ở thanh trên, chỉ lưu bằng "Lưu thành bản nháp mới".
  const editing = vm.state.kind === 'editing' && !vm.deleted;
  useLayoutEffect(() => {
    nav.setOptions({
      headerRight: editing
        ? () => <Button label={t('writing.compose.saveDraft')} variant="ghost" size="sm" onPress={() => void latest.current.saveDraft()} testID="writing-save-draft" />
        : undefined,
    });
  }, [nav, editing, t]);

  const onSubmit = async () => {
    const r = await vm.submit();
    if (r) nav.replace('WritingGrading', { submissionId: r.submissionId });
  };

  if (vm.state.kind === 'loading') return <Screen edges={['bottom']}>{null}</Screen>;

  if (vm.state.kind === 'missing') {
    return (
      <Screen edges={['bottom']} contentStyle={styles.content}>
        <InlineAlert tone="info" message={t('writing.compose.missing')} testID="writing-draft-missing" />
        <Button label={t('writing.compose.backToHub')} variant="secondary" onPress={() => nav.goBack()} />
      </Screen>
    );
  }

  if (vm.state.kind === 'quota') {
    const at = formatDateTime(vm.state.resetsAt, i18n.language);
    return (
      <Screen
        edges={['bottom']}
        contentStyle={[styles.content, styles.center]}
        footer={<Button label={t('writing.compose.backToHub')} size="lg" fullWidth onPress={() => nav.goBack()} testID="writing-quota-back" />}
        testID="writing-quota"
      >
        <Mascot pose="comfort" width={150} />
        <Text style={[theme.typeScale.h1, styles.textCenter, { color: theme.colors.textPrimary }]} accessibilityRole="header">
          {t('writing.limit.title')}
        </Text>
        <Text style={[theme.typeScale.body, styles.textCenter, { color: theme.colors.textSecondary }]}>
          {vm.state.dailyLimit != null ? t('writing.limit.body', { limit: vm.state.dailyLimit }) : t('writing.limit.bodyNoLimit')}
        </Text>
        <View style={[styles.saved, { backgroundColor: theme.colors.infoBg, borderRadius: theme.radii.card }]}>
          <UIIcon name="Save" size={24} color={theme.colors.infoFg} />
          <View style={styles.flex}>
            <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.infoFg }]}>{t('writing.limit.saved')}</Text>
            <Text style={[theme.typeScale.caption, { color: theme.colors.infoFg }]}>
              {at ? t('writing.limit.resetsAt', { at }) : t('writing.limit.resetsLater')}
            </Text>
          </View>
        </View>
      </Screen>
    );
  }

  const prompt = vm.prompt;
  const meta = (() => {
    const range = t('writing.wordRange', { min: vm.range.minWords, max: vm.range.maxWords });
    return prompt?.taskType ? `${t(`writing.taskType.${prompt.taskType}`)} · ${range}` : range;
  })();
  const over = vm.check.status === 'tooLong';
  const quota = quotaLabel(params.quota ?? null);
  const hint =
    vm.check.status === 'tooShort'
      ? t('writing.compose.tooShort', { count: vm.range.minWords - vm.check.count, min: vm.range.minWords })
      : over
        ? t('writing.compose.tooLong', { max: vm.range.maxWords })
        : null;

  return (
    <View style={styles.flex}>
      <Screen
        edges={['bottom']}
        contentStyle={styles.content}
        footer={
          <View style={styles.footer}>
            {quota ? (
              <Text
                style={[theme.typeScale.caption, styles.textCenter, { color: quota.exhausted ? theme.colors.warnFg : theme.colors.textTertiary }]}
                testID="writing-compose-quota"
              >
                {t(quota.key, quota.values)}
              </Text>
            ) : null}
            <Button
              label={t('writing.compose.submit')}
              size="lg"
              fullWidth
              loading={vm.submitting}
              disabled={!vm.canSubmit}
              onPress={() => void onSubmit()}
              testID="writing-submit"
            />
          </View>
        }
        testID="writing-compose"
      >
        {/* Đề bài (Figma 40: nền info, bo 24). */}
        <View style={[styles.prompt, { backgroundColor: theme.colors.infoBg, borderRadius: theme.radii.card }]}>
          <View style={styles.promptHead}>
            <Text style={[theme.typeScale.captionBold, styles.flex, { color: theme.colors.infoFg }]}>
              {t(prompt ? 'writing.compose.promptLabel' : 'writing.compose.freeformLabel').toLocaleUpperCase()}
            </Text>
            <PromptSourceChip source={draftPromptSource(prompt)} testID="writing-compose-source" />
          </View>
          <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]} testID="writing-prompt-text">
            {prompt?.promptText ?? t('writing.compose.freeformBody')}
          </Text>
          <Text style={[theme.typeScale.caption, { color: theme.colors.infoFg }]}>{meta}</Text>
        </View>

        {prompt?.fallbackReason ? <InlineAlert tone="info" message={t('writing.compose.fallback')} testID="writing-fallback" /> : null}
        {!vm.online ? <InlineAlert tone="info" message={t('writing.compose.offline')} testID="writing-compose-offline" /> : null}
        {vm.error ? <InlineAlert tone="warn" message={errorMessage(vm.error, t)} testID={`writing-error-${vm.error.kind}`} /> : null}
        {vm.deleted ? (
          <View style={styles.deletedActions}>
            <Button
              label={t('writing.compose.saveAsNew')}
              variant="secondary"
              fullWidth
              loading={vm.savingAsNew}
              onPress={() => void vm.saveAsNew()}
              testID="writing-deleted-save-new"
            />
            <Button label={t('writing.compose.backToDrafts')} variant="ghost" fullWidth onPress={() => nav.goBack()} testID="writing-deleted-back" />
          </View>
        ) : null}

        {vm.freeform ? (
          <Input
            label={t('writing.compose.titleLabel')}
            value={vm.title}
            onChangeText={vm.setTitle}
            placeholder={t('writing.compose.titlePlaceholder')}
            maxLength={TITLE_MAX}
            autoCapitalize="sentences"
            returnKeyType="next"
            testID="writing-title"
          />
        ) : null}
        <TextArea
          value={vm.text}
          onChangeText={vm.setText}
          placeholder={t('writing.compose.placeholder')}
          counter={t('writing.compose.counter', { count: vm.check.count, max: vm.range.maxWords })}
          invalid={over}
          accessibilityLabel={t('writing.compose.inputLabel')}
          autoCapitalize="sentences"
          testID="writing-text"
        />
        {hint ? (
          <Text style={[theme.typeScale.captionBold, { color: over ? theme.colors.warnFg : theme.colors.textTertiary }]} testID="writing-hint">
            {hint}
          </Text>
        ) : null}
        {vm.canDiscard ? (
          <View style={styles.discard}>
            <Button
              label={t('writing.compose.discard')}
              variant="danger"
              renderLeftIcon={(c, sz) => <UIIcon name="Trash" size={sz} color={c} />}
              onPress={vm.askDiscard}
              testID="writing-discard"
            />
          </View>
        ) : null}
      </Screen>
      <ConfirmDialog
        visible={vm.confirmDiscard}
        title={t('writing.compose.discardTitle')}
        message={vm.discardWarnsHeld ? `${t('writing.compose.discardMessage')} ${t('writing.compose.discardHeldNote')}` : t('writing.compose.discardMessage')}
        confirmLabel={t('writing.compose.discard')}
        cancelLabel={t('common.cancel')}
        destructive
        renderIcon={(c, sz) => <UIIcon name="Trash" size={sz} color={c} />}
        onCancel={vm.cancelDiscard}
        onConfirm={() => void vm.discard()}
        testID="writing-discard-confirm"
      />
      <ConfirmDialog
        visible={leaveAction !== null}
        title={t('writing.compose.leaveDeletedTitle')}
        message={t('writing.compose.leaveDeletedMessage')}
        confirmLabel={t('writing.compose.leaveDeletedConfirm')}
        cancelLabel={t('common.cancel')}
        destructive
        renderIcon={(c, sz) => <UIIcon name="Trash" size={sz} color={c} />}
        onCancel={() => setLeaveAction(null)}
        onConfirm={() => {
          const go = leaveAction;
          setLeaveAction(null);
          vm.abandonDeleted();
          go?.();
        }}
        testID="writing-leave-deleted-confirm"
      />
      {vm.toast ? (
        <Toast
          message={t(`writing.compose.toast.${vm.toast.kind}`)}
          tone={vm.toast.kind === 'saved' || vm.toast.kind === 'discarded' || vm.toast.kind === 'savedAsNew' ? 'success' : 'warn'}
          nonce={vm.toast.nonce}
          onHide={vm.clearToast}
          testID="writing-toast"
        />
      ) : null}
    </View>
  );
}

function errorMessage(e: WritingError, t: (key: string, o?: Record<string, unknown>) => string): string {
  switch (e.kind) {
    case 'wordCount':
      return e.wordCount != null && e.minWords != null && e.maxWords != null
        ? t('writing.compose.error.wordCount', { count: e.wordCount, min: e.minWords, max: e.maxWords })
        : t('writing.compose.error.wordCountPlain');
    case 'quota':
      return t('writing.limit.title');
    default:
      return t(`writing.compose.error.${e.kind}`);
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 16 },
  footer: { gap: 6 },
  center: { alignItems: 'center' },
  textCenter: { textAlign: 'center', alignSelf: 'stretch' },
  prompt: { padding: 20, gap: 8 },
  promptHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, alignSelf: 'stretch' },
  discard: { alignItems: 'flex-start' },
  deletedActions: { gap: 8 },
});
