import React, { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useInTabs } from '../../../app/navigation/useInTabs';
import type { PracticeStackParamList } from '../../../app/navigation/types';
import { AssistantPromptCard, Button, Chip, ConfirmDialog, IconButton, InlineAlert, Screen, Tabs, Tag, Toast } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { formatDayMonth } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { draftPromptSource, promptSourceBadge, quotaLabel, showQuotaHeld, submissionTarget, submissionTitle, topicProgress, wordRangeOf } from '../application';
import type { HistoryItem, HubTab, WritingBankPrompt, WritingDraft, WritingError } from '../application';
import { PromptSourceChip } from './PromptSourceChip';
import { WritingSubmittedTab } from './WritingSubmittedTab';
import { useWritingHubTab } from './useWritingHubTab';
import { useWritingHubViewModel } from './useWritingHubViewModel';
import { useWritingSubmittedViewModel } from './useWritingSubmittedViewModel';

type Nav = NativeStackNavigationProp<PracticeStackParamList>;

/** Bề rộng thẻ nháp trong dải cuộn ngang (thấy một phần thẻ kế tiếp để biết còn cuộn được). */
const DRAFT_CARD_WIDTH = 260;

/**
 * 39 Writing Hub (UC-10, UC-23, UC-24), 2 tab (GAP-86): "Đề bài" (Thỏ PELA tạo đề ở đầu trang kèm "Viết tự do", nháp,
 * chủ đề, đề gợi ý) và "Bài đã nộp" (thay màn Lịch sử, FLOW-20). Thêm so với Figma: chọn chủ đề, nháp trên máy (FLOW-8),
 * thẻ trợ lý tạo đề (GAP-11, GAP-85), offline, xóa nháp ngay ở hàng "Bài nháp" (GAP-141). Độ khó Dễ/Vừa/Khó của Figma không có trong API: hiện dạng bài và số từ.
 */
export function WritingHubScreen() {
  const { t, i18n } = useTranslation();
  const inTabs = useInTabs();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const params = useRoute<RouteProp<PracticeStackParamList, 'WritingHub'>>().params;
  const notice = params?.notice ?? null;
  const vm = useWritingHubViewModel();
  const submitted = useWritingSubmittedViewModel(vm.reloadDrafts);
  const clearTabParam = useCallback(() => nav.setParams({ tab: undefined }), [nav]);
  const { tab, setTab } = useWritingHubTab(params?.tab, clearTabParam);

  const day = (iso: string | null | undefined) => (iso ? formatDayMonth(new Date(iso), i18n.language) : null);
  const section = (label: string) => (
    <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]} accessibilityRole="header">
      {label.toLocaleUpperCase()}
    </Text>
  );
  const rowStyle = [styles.row, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }];

  const onGenerate = async () => {
    const prompt = await vm.generate();
    if (prompt && vm.topic) nav.navigate('WritingCompose', { prompt, topic: vm.topic, quota: composeQuota });
  };
  const openPrompt = (p: WritingBankPrompt) => nav.navigate('WritingCompose', { prompt: vm.choose(p), topic: vm.topic ?? undefined, quota: composeQuota });
  const openSubmission = (x: HistoryItem) =>
    submissionTarget(x) === 'result'
      ? nav.navigate('WritingResult', { submissionId: x.submissionId })
      : nav.navigate('WritingGrading', { submissionId: x.submissionId });

  const promptMeta = (p: { taskType?: WritingBankPrompt['taskType']; minWords?: number | null; maxWords?: number | null }) => {
    const r = wordRangeOf(p);
    const range = t('writing.wordRange', { min: r.minWords, max: r.maxWords });
    return p.taskType ? `${t(`writing.taskType.${p.taskType}`)} · ${range}` : range;
  };

  const errorKind = (e: WritingError) => (e.kind === 'offline' || e.kind === 'network' ? e.kind : 'unknown');

  const renderDraft = (d: WritingDraft) => {
    const source = draftPromptSource(d.prompt);
    const held = showQuotaHeld(d, vm.quota);
    const title = submissionTitle({ promptSource: source, promptText: d.prompt?.promptText, title: d.title, text: d.text }) ?? t('writing.hub.freeformTitle');
    return (
    <Pressable
      key={d.draftId}
      onPress={() => nav.navigate('WritingCompose', { draftId: d.draftId, quota: composeQuota })}
      accessibilityRole="button"
      style={({ pressed }) => [rowStyle, styles.draftCard, pressed && styles.pressed]}
      testID={`writing-draft-${d.draftId}`}
    >
      <UIIcon name="Save" size={24} color={theme.colors.textBrand} />
      <View style={styles.flex}>
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>
          {t('writing.hub.draftMeta', { count: d.wordCount, date: day(d.updatedAt) })}
        </Text>
        {held || promptSourceBadge(source) ? (
          <View style={styles.chips}>
            <PromptSourceChip source={source} />
            {held ? <Chip label={t('writing.hub.quotaHeld')} tone="amber" /> : null}
          </View>
        ) : null}
      </View>
      <IconButton
        variant="ghost"
        renderIcon={(_, sz) => <UIIcon name="Trash" size={sz} color={theme.colors.warnFg} />}
        accessibilityLabel={t('writing.hub.discardOne', { title })}
        onPress={() => vm.askDiscard(d.draftId)}
        disabled={vm.discarding}
        testID={`writing-draft-discard-${d.draftId}`}
      />
    </Pressable>
    );
  };

  const renderPrompts = () => {
    if (vm.topics.kind === 'error') {
      if (vm.topics.error.kind === 'levelRequired') {
        return <InlineAlert tone="info" message={t('writing.hub.levelRequired')} testID="writing-level-required" />;
      }
      return <LearningStateView kind={errorKind(vm.topics.error)} onRetry={vm.retry} offlineBody={t('writing.hub.offlineBody')} />;
    }
    if (vm.topics.kind === 'loading') return <LearningStateView kind="loading" />;
    // Câu riêng của Writing (không dùng câu "Lộ trình đang được chuẩn bị" của Lộ trình).
    if (vm.topics.data.length === 0) {
      return (
        <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]} testID="writing-topics-empty">
          {t('writing.hub.noTopics')}
        </Text>
      );
    }
    return (
      <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tags} accessibilityRole="tablist">
          {vm.topics.data.map((x) => {
            const { done, total } = topicProgress(x);
            return (
              <Tag
                key={x.name}
                label={t('writing.hub.topicTag', { name: x.name, done, total })}
                accessibilityLabel={t(x.preferred ? 'writing.hub.topicA11yPreferred' : 'writing.hub.topicA11y', { name: x.name, done, total })}
                renderIcon={
                  x.preferred
                    ? (selected) => <UIIcon name="StarOutline" size={16} color={selected ? theme.colors.textBrand : theme.colors.textSecondary} />
                    : undefined
                }
                selected={x.name === vm.topic}
                onPress={() => vm.selectTopic(x.name)}
                testID={`writing-topic-${x.name}`}
              />
            );
          })}
        </ScrollView>
        {section(t('writing.hub.suggested'))}
        {vm.prompts.kind === 'loading' ? <LearningStateView kind="loading" /> : null}
        {vm.prompts.kind === 'error' ? (
          <LearningStateView kind={errorKind(vm.prompts.error)} onRetry={vm.retryPrompts} offlineBody={t('writing.hub.offlineBody')} />
        ) : null}
        {vm.prompts.kind === 'ready' && vm.prompts.data.items.length === 0 ? (
          <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]} testID="writing-prompts-empty">
            {t('writing.hub.noPrompts')}
          </Text>
        ) : null}
        {vm.prompts.kind === 'ready'
          ? vm.prompts.data.items.map((p) => (
              <Pressable
                key={p.questionId}
                onPress={() => openPrompt(p)}
                accessibilityRole="button"
                style={({ pressed }) => [rowStyle, pressed && styles.pressed]}
                testID={`writing-prompt-${p.questionId}`}
              >
                <UIIcon name="Edit" size={32} color={theme.colors.textBrand} />
                <View style={styles.flex}>
                  <Text style={[theme.typeScale.bodyBold, { color: theme.colors.textPrimary }]} numberOfLines={3}>
                    {p.text}
                  </Text>
                  <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{promptMeta(p)}</Text>
                </View>
                {p.done ? <Chip label={t('writing.hub.done')} tone="mint" /> : null}
              </Pressable>
            ))
          : null}
      </>
    );
  };

  /** Lượt chấm còn lại hôm nay (API-54): tab Đề bài, ngay dưới thẻ Thỏ PELA. */
  const quota = quotaLabel(vm.quota);
  const quotaChip = quota ? (
    <Chip label={t(quota.key, quota.values)} tone={quota.exhausted ? 'coral' : 'sky'} size="md" testID="writing-quota" />
  ) : null;
  // Soạn bài hiện cùng số lượt cạnh nút Nộp bài.
  const composeQuota = vm.quota ?? undefined;

  const header = (
    <View style={styles.header}>
      <Tabs<HubTab>
        items={[
          { key: 'prompts', label: t('writing.hub.tabs.prompts') },
          { key: 'submitted', label: t('writing.hub.tabs.submitted') },
        ]}
        value={tab}
        onChange={setTab}
        testID="writing-hub-tabs"
      />
    </View>
  );

  const renderPromptsTab = () => (
    <>
      {/* GAP-11, GAP-85: Thỏ PELA tạo đề theo topic + trình độ (UC-24); lỗi hoặc dưới ngưỡng thì server trả đề có sẵn. */}
      <AssistantPromptCard
        message={t(`writing.assistant.${vm.assistant.message}`, { topic: vm.topic ?? '' })}
        speaker={t('writing.assistant.speaker')}
        pose={vm.assistant.pose}
        showMascot={vm.assistant.showMascot}
        actionLabel={t(vm.assistant.kind === 'error' ? 'writing.assistant.retry' : 'writing.assistant.create')}
        onAction={() => void onGenerate()}
        loading={vm.assistant.loading}
        disabled={vm.assistant.disabled}
        secondaryLabel={t('writing.hub.freeform')}
        onSecondary={() => nav.navigate('WritingCompose', { quota: composeQuota })}
        testID={`writing-assistant-${vm.assistant.kind}`}
      />
      {quotaChip}
      {!vm.online ? <InlineAlert tone="info" message={t('writing.hub.offline')} testID="writing-offline" /> : null}
      {vm.online && vm.stale ? (
        <InlineAlert
          tone="info"
          message={t('writing.hub.stale')}
          action={<Button size="sm" variant="ghost" label={t('common.retry')} onPress={vm.retry} testID="writing-stale-retry" />}
          testID="writing-stale"
        />
      ) : null}

      {vm.drafts.length > 0 ? (
        <View style={styles.group}>
          <View style={styles.sectionRow}>
            {section(t('writing.hub.drafts'))}
            {vm.drafts.length > 1 ? (
              <Button
                size="sm"
                variant="ghost"
                label={t('writing.hub.discardAll', { count: vm.drafts.length })}
                onPress={vm.askDiscardAll}
                disabled={vm.discarding}
                testID="writing-drafts-discard-all"
              />
            ) : null}
          </View>
          {/* Dải tràn ra mép màn (lề âm + đệm bằng lề màn) để thẻ cuộn tới mép và bóng không bị cắt. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -theme.spacing.screenGutter }}
            contentContainerStyle={[styles.drafts, { paddingHorizontal: theme.spacing.screenGutter }]}
            testID="writing-drafts"
          >
            {vm.drafts.map(renderDraft)}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.group}>{renderPrompts()}</View>
    </>
  );

  return (
    <View style={styles.flex}>
      <Screen
        // Trong tab thì BottomNav đã chừa safe area dưới.
        edges={inTabs ? [] : ['bottom']}
        header={header}
        scroll={tab === 'prompts'}
        contentStyle={tab === 'prompts' ? styles.content : styles.listFrame}
        testID="writing-hub"
      >
        {tab === 'prompts' ? (
          renderPromptsTab()
        ) : (
          <WritingSubmittedTab
            vm={submitted}
            onOpen={openSubmission}
            onShowPrompts={() => setTab('prompts')}
          />
        )}
      </Screen>
      <Toast
        message={notice ? t(`writing.hub.toast.${notice}`) : null}
        tone="warn"
        onHide={() => nav.setParams({ notice: undefined })}
        testID="writing-hub-toast"
      />
      <ConfirmDialog
        visible={vm.discardAsk !== null}
        title={
          vm.discardAsk?.kind === 'all'
            ? t('writing.hub.discardAllTitle', { count: vm.discardAsk.count })
            : t('writing.compose.discardTitle')
        }
        message={vm.discardWarnsHeld ? `${t('writing.compose.discardMessage')} ${t('writing.compose.discardHeldNote')}` : t('writing.compose.discardMessage')}
        confirmLabel={t(vm.discardAsk?.kind === 'all' ? 'writing.hub.discardAllConfirm' : 'writing.compose.discard')}
        cancelLabel={t('common.cancel')}
        destructive
        renderIcon={(c, sz) => <UIIcon name="Trash" size={sz} color={c} />}
        onCancel={vm.cancelDiscard}
        onConfirm={() => void vm.confirmDiscard()}
        testID="writing-drafts-discard-confirm"
      />
      <Toast
        message={vm.discardToast ? t(`writing.hub.discardToast.${vm.discardToast.kind}`, { count: vm.discardToast.count }) : null}
        tone={vm.discardToast?.kind === 'discardFailed' ? 'warn' : 'success'}
        nonce={vm.discardToast?.nonce}
        onHide={vm.clearDiscardToast}
        testID="writing-drafts-discard-toast"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 20 },
  group: { gap: 12 },
  tags: { gap: 8, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 44 },
  pressed: { opacity: 0.85 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  header: { gap: 12, paddingBottom: 4 },
  drafts: { gap: 12, paddingVertical: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  draftCard: { width: DRAFT_CARD_WIDTH, alignItems: 'flex-start' },
  // Tab Bài đã nộp: FlatList tự cuộn và tự chừa safe area dưới, khung không đệm dưới.
  listFrame: { gap: 0, paddingBottom: 0 },
});
