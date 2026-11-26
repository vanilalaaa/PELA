import { useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { percent } from '../../home/application/homeUseCases';
import { defaultExpandedTopic, orderedTopics, topicView } from '../application/roadmapUseCases';

/**
 * ViewModel 17 Roadmap (UC-06, BR-20). Dùng chung dữ liệu với Home (ảnh chụp offline). `focusTopicId`: Topic
 * cần mở khi vào từ Home.
 */
export function useRoadmapViewModel(focusTopicId: string | undefined) {
  const { home, roadmap } = useUseCases();
  const road = useSnapshotResource('roadmap', roadmap.snapshots, roadmap.getRoadmap);
  const summary = useSnapshotResource('home', home.snapshots, home.getSummary);
  const topics = road.data ? orderedTopics(road.data).map(topicView) : null;

  // Người dùng mở/đóng thì ghi đè; mặc định mở Topic đang học và Topic được chọn từ Home.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [lastFocus, setLastFocus] = useState(focusTopicId);
  if (focusTopicId !== lastFocus) {
    setLastFocus(focusTopicId);
    if (focusTopicId) setOverrides((o) => ({ ...o, [focusTopicId]: true }));
  }
  const defaultId = road.data ? defaultExpandedTopic(road.data) : null;
  const isExpanded = (id: string) => overrides[id] ?? (id === focusTopicId || id === defaultId);

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([road.refresh(), summary.refresh()]);
    setRefreshing(false);
  };

  const status: 'loading' | 'ready' | 'empty' | 'offline' | 'network' | 'unknown' = topics
    ? topics.length === 0
      ? 'empty'
      : 'ready'
    : road.loading
      ? 'loading'
      : (road.error ?? 'unknown');

  return {
    status,
    online: road.online,
    stale: !road.loading && !summary.loading && (road.stale || summary.stale),
    refreshing,
    refresh,
    cefrLevel: road.data?.cefrLevel ?? summary.data?.cefrLevel ?? null,
    overallPercent: summary.data ? percent(summary.data.skills.overall) : null,
    starTotal: summary.data?.starTotal ?? null,
    streak: summary.data?.currentStreak ?? null,
    topics,
    isExpanded,
    toggle: (id: string) => setOverrides((o) => ({ ...o, [id]: !isExpanded(id) })),
  };
}
