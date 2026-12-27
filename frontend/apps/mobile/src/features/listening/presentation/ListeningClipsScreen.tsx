import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useLearnerStats } from '../../../app/hooks/useLearnerStats';
import { useInTabs } from '../../../app/navigation/useInTabs';
import type { PracticeStackParamList } from '../../../app/navigation/types';
import { Screen, ScreenHeader, StarRating } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import { formatClock } from '../application';
import { ListeningStatPills } from './ListeningStatPills';
import { useListeningClipsViewModel } from './useListeningCatalog';

type Nav = NativeStackNavigationProp<PracticeStackParamList>;

/**
 * Danh sách bài nghe của một chủ đề (UC-11, Listening.Clip.Select). Figma chưa có frame (GAP-90): dựng theo phong
 * cách 37. Mỗi dòng: tiêu đề bài (tiếng Anh, dữ liệu), thời lượng, số câu và số sao tốt nhất (BR-36).
 */
export function ListeningClipsScreen() {
  const { t } = useTranslation();
  const inTabs = useInTabs();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { topic } = useRoute<RouteProp<PracticeStackParamList, 'ListeningClips'>>().params;
  const vm = useListeningClipsViewModel(topic);
  const stats = useLearnerStats();
  const s = vm.state;

  return (
    <Screen edges={inTabs ? ['top'] : ['top', 'bottom']} contentStyle={styles.content} testID="listening-clips">
      <ScreenHeader
        inset
        onBack={() => nav.goBack()}
        backLabel={t('common.back')}
        title={topic}
        titleSize="h1"
        trailing={<ListeningStatPills stats={stats} />}
        testID="listening-clips-back"
      />
      <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('listening.clips.subtitle')}</Text>

      {s.kind === 'loading' ? <LearningStateView kind="loading" /> : null}
      {s.kind === 'error' ? <LearningStateView kind={s.error} onRetry={() => void vm.retry()} retrying={vm.retrying} offlineBody={t('listening.clips.offlineBody')} /> : null}
      {s.kind === 'ready' && s.data.length === 0 ? <LearningStateView kind="empty" emptyTitle={t('listening.clips.emptyTitle')} emptyBody={t('listening.emptyBody')} /> : null}
      {s.kind === 'ready' && s.stale ? <StaleNotice onRetry={() => void vm.retry()} online={vm.online} /> : null}
      {s.kind === 'ready'
        ? s.data.map((clip) => (
            <Pressable
              key={clip.clipId}
              onPress={() => nav.navigate('ListeningSession', { clipId: clip.clipId })}
              accessibilityRole="button"
              accessibilityLabel={`${clip.title}, ${formatClock(clip.durationSec)}, ${t('listening.clips.questions', { count: clip.questionCount })}`}
              style={[styles.row, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]}
              testID={`listening-clip-${clip.clipId}`}
            >
              <View style={styles.flex}>
                <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]}>{clip.title}</Text>
                <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]}>
                  {formatClock(clip.durationSec)} · {t('listening.clips.questions', { count: clip.questionCount })}
                </Text>
                {clip.bestStars !== null ? <StarRating value={clip.bestStars} size={18} /> : null}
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
  flex: { flex: 1, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
});
