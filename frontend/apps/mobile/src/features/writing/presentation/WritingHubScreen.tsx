import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../../app/navigation/types';
import { Button, Chip, InlineAlert, Screen, Tag, Toast } from '../../../core/ui/components';
import type { ChipTone } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { formatDayMonth } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { scoreBand, scoreOutOfTen, wordRangeOf } from '../application';
import type { WritingBankPrompt, WritingDraft, WritingError, WritingHistoryPage } from '../application';
import { useWritingHubViewModel } from './useWritingHubViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type RecentItem = WritingHistoryPage['items'][number];

const BAND_TONE: Record<ReturnType<typeof scoreBand>, ChipTone> = { needsWork: 'coral', fair: 'sky', good: 'mint' };

/**
 * 39 Writing Hub (UC-10, UC-23, UC-24). Thêm so với Figma: chọn chủ đề, nháp trên máy (FLOW-8), "Để AI tạo đề mới"
 * (GAP-11), "Xem tất cả" (FLOW-20), offline. Độ khó Dễ/Vừa/Khó của Figma không có trong API: hiện dạng bài và số từ.
 */
export function WritingHubScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const notice = useRoute<RouteProp<RootStackParamList, 'WritingHub'>>().params?.notice ?? null;
  const vm = useWritingHubViewModel();

  const day = (iso: string | null | undefined) => (iso ? formatDayMonth(new Date(iso), i18n.language) : null);
  const section = (label: string) => (
    <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]} accessibilityRole="header">
      {label.toLocaleUpperCase()}
    </Text>
  );
  const rowStyle = [styles.row, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }];

  const onGenerate = async () => {
    const prompt = await vm.generate();
    if (prompt && vm.topic) nav.navigate('WritingCompose', { prompt, topic: vm.topic });
  };
  const openPrompt = (p: WritingBankPrompt) => nav.navigate('WritingCompose', { prompt: vm.choose(p), topic: vm.topic ?? undefined });
  const openRecent = (x: RecentItem) =>
    x.status === 'pending' || x.status === 'retry_queued'
      ? nav.navigate('WritingGrading', { submissionId: x.submissionId })
      : nav.navigate('WritingResult', { submissionId: x.submissionId });

  const promptMeta = (p: { taskType?: WritingBankPrompt['taskType']; minWords?: number | null; maxWords?: number | null }) => {
    const r = wordRangeOf(p);
    const range = t('writing.wordRange', { min: r.minWords, max: r.maxWords });
    return p.taskType ? `${t(`writing.taskType.${p.taskType}`)} · ${range}` : range;
  };

  const errorKind = (e: WritingError) => (e.kind === 'offline' || e.kind === 'network' ? e.kind : 'unknown');

  const renderDraft = (d: WritingDraft) => (
    <Pressable
      key={d.draftId}
      onPress={() => nav.navigate('WritingCompose', { draftId: d.draftId })}
      accessibilityRole="button"
      style={({ pressed }) => [rowStyle, pressed && styles.pressed]}
      testID={`writing-draft-${d.draftId}`}
    >
      <UIIcon name="Save" size={24} color={theme.colors.textBrand} />
      <View style={styles.flex}>
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} numberOfLines={2}>
          {d.prompt?.promptText ?? t('writing.hub.freeformTitle')}
        </Text>
        <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>
          {t('writing.hub.draftMeta', { count: d.wordCount, date: day(d.updatedAt) })}
        </Text>
        {d.status === 'quotaHeld' ? (
          <View style={styles.chipStart}>
            <Chip label={t('writing.hub.quotaHeld')} tone="amber" />
          </View>
        ) : null}
      </View>
    </Pressable>
  );

  const renderPrompts = () => {
    if (vm.topics.kind === 'error') {
      if (vm.topics.error.kind === 'levelRequired') {
        return <InlineAlert tone="info" message={t('writing.hub.levelRequired')} testID="writing-level-required" />;
      }
      return <LearningStateView kind={errorKind(vm.topics.error)} onRetry={vm.retry} offlineBody={t('writing.hub.offlineBody')} />;
    }
    if (vm.topics.kind === 'loading') return <LearningStateView kind="loading" />;
    if (vm.topics.data.length === 0) return <LearningStateView kind="empty" />;
    return (
      <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tags} accessibilityRole="tablist">
          {vm.topics.data.map((x) => (
            <Tag
              key={x.topicId}
              label={x.name}
              selected={x.name === vm.topic}
              onPress={() => vm.selectTopic(x.name)}
              testID={`writing-topic-${x.topicId}`}
            />
          ))}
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
        {/* GAP-11: đề do AI tạo theo topic + trình độ (UC-24); lỗi hoặc dưới ngưỡng thì server trả đề có sẵn. */}
        <Button
          label={t('writing.hub.generate')}
          variant="soft"
          fullWidth
          loading={vm.generating}
          disabled={!vm.canGenerate}
          onPress={() => void onGenerate()}
          testID="writing-generate"
        />
        {vm.generateFailed ? <InlineAlert tone="warn" message={t('writing.hub.generateFailed')} testID="writing-generate-failed" /> : null}
      </>
    );
  };

  const renderRecent = () => {
    if (vm.recent.kind !== 'ready' || vm.recent.data.length === 0) return null;
    return (
      <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.card }]}>
        <View style={styles.head}>
          {section(t('writing.hub.recent'))}
          <View style={styles.flex} />
          <Button label={t('writing.hub.seeAll')} variant="ghost" size="sm" onPress={() => nav.navigate('WritingHistory')} testID="writing-see-all" />
        </View>
        {vm.recent.data.map((x) => {
          const graded = x.status === 'graded' && x.score != null;
          const chip = graded
            ? { label: scoreOutOfTen(x.score ?? 0), tone: BAND_TONE[scoreBand(x.starsEarned ?? 0)] }
            : x.status === 'failed'
              ? { label: t('writing.status.failed'), tone: 'coral' as const }
              : x.status === 'retry_queued'
                ? { label: t('writing.status.retryQueued'), tone: 'amber' as const }
                : { label: t('writing.status.pending'), tone: 'sky' as const };
          const date = day(x.submittedAt);
          return (
            <Pressable
              key={x.submissionId}
              onPress={() => openRecent(x)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.recentRow, pressed && styles.pressed]}
              testID={`writing-recent-${x.submissionId}`}
            >
              <View style={styles.flex}>
                <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} numberOfLines={1}>
                  {x.promptText ?? t('writing.hub.freeformTitle')}
                </Text>
                {date ? (
                  <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{t('writing.hub.submittedOn', { date })}</Text>
                ) : null}
              </View>
              <Chip label={chip.label} tone={chip.tone} />
            </Pressable>
          );
        })}
      </View>
    );
  };

  return (
    <View style={styles.flex}>
      <Screen
        edges={['bottom']}
        contentStyle={styles.content}
        footer={
          <Button
            label={t('writing.hub.freeform')}
            size="lg"
            fullWidth
            renderLeftIcon={(color, size) => <UIIcon name="Pen" size={size} color={color} />}
            onPress={() => nav.navigate('WritingCompose', {})}
            testID="writing-freeform"
          />
        }
        testID="writing-hub"
      >
        {vm.quota ? (
          <Chip
            label={
              vm.quota.limit != null
                ? t('writing.hub.quota', { left: vm.quota.left, limit: vm.quota.limit })
                : t('writing.hub.quotaLeft', { left: vm.quota.left })
            }
            tone={vm.quota.left > 0 ? 'sky' : 'coral'}
            size="md"
            testID="writing-quota"
          />
        ) : null}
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
            {section(t('writing.hub.drafts'))}
            {vm.drafts.map(renderDraft)}
          </View>
        ) : null}

        <View style={styles.group}>{renderPrompts()}</View>

        {renderRecent()}
      </Screen>
      <Toast
        message={notice ? t(`writing.hub.toast.${notice}`) : null}
        tone="warn"
        onHide={() => nav.setParams({ notice: undefined })}
        testID="writing-hub-toast"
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
  chipStart: { alignSelf: 'flex-start', marginTop: 4 },
  card: { padding: 16, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center' },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 44 },
});
