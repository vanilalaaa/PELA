import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useLearnerStats } from '../../../app/hooks/useLearnerStats';
import { useInTabs } from '../../../app/navigation/useInTabs';
import type { PracticeStackParamList } from '../../../app/navigation/types';
import { Screen, ScreenHeader } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import { hasTopicProgress } from '../application';
import { ListeningStatPills } from './ListeningStatPills';
import { useListeningTopicsViewModel } from './useListeningCatalog';

type Nav = NativeStackNavigationProp<PracticeStackParamList>;

/**
 * 37 Chủ đề nghe (UC-11, Listening.Topic.Select): danh sách chủ đề theo trình độ, mỗi dòng có số bài và tiến độ
 * "đã nghe" (API-57, tạm). Tên chủ đề là dữ liệu tiếng Anh, giữ nguyên. Thêm so với Figma: loading, rỗng, lỗi, offline.
 */
export function ListeningTopicsScreen() {
  const { t } = useTranslation();
  const inTabs = useInTabs();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useListeningTopicsViewModel();
  const stats = useLearnerStats();
  const s = vm.state;

  return (
    <Screen edges={inTabs ? ['top'] : ['top', 'bottom']} contentStyle={styles.content} testID="listening-topics">
      <ScreenHeader
        inset
        onBack={() => nav.goBack()}
        backLabel={t('common.back')}
        title={t('listening.topics.title')}
        titleSize="h1"
        trailing={<ListeningStatPills stats={stats} />}
        testID="listening-back"
      />
      <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('listening.topics.subtitle')}</Text>

      {s.kind === 'loading' ? <LearningStateView kind="loading" /> : null}
      {s.kind === 'error' ? <LearningStateView kind={s.error} onRetry={() => void vm.retry()} retrying={vm.retrying} offlineBody={t('listening.topics.offlineBody')} /> : null}
      {s.kind === 'ready' && s.data.length === 0 ? <LearningStateView kind="empty" emptyTitle={t('listening.topics.emptyTitle')} emptyBody={t('listening.emptyBody')} /> : null}
      {s.kind === 'ready' && s.stale ? <StaleNotice onRetry={() => void vm.retry()} online={vm.online} /> : null}
      {s.kind === 'ready'
        ? s.data.map((topic) => (
            <Pressable
              key={topic.topic}
              onPress={() => nav.navigate('ListeningClips', { topic: topic.topic })}
              accessibilityRole="button"
              accessibilityLabel={`${topic.topic}, ${t('listening.topics.count', { count: topic.clipCount })}`}
              style={[styles.row, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]}
              testID={`listening-topic-${topic.topic}`}
            >
              <PelaIcon name="Listening" size={32} />
              <View style={styles.flex}>
                <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]}>{topic.topic}</Text>
                <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]}>
                  {hasTopicProgress(topic.completedCount, topic.clipCount)
                    ? t('listening.topics.countProgress', { count: topic.clipCount, done: topic.completedCount })
                    : t('listening.topics.count', { count: topic.clipCount })}
                </Text>
              </View>
              <UIIcon name="CaretRight" size={18} color={theme.colors.textTertiary} />
            </Pressable>
          ))
        : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 24 },
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
});
