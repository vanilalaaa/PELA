import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useSession } from '../../../app/session/sessionStore';
import type { OpenTarget } from './LessonPath';
import type { LocalProgress } from '../application/roadmapUseCases';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { percent } from '../../home/application/homeUseCases';
import { defaultExpandedTopic, orderedTopics, topicView } from '../application/roadmapUseCases';

/**
 * ViewModel 17 Roadmap (UC-06, BR-20). Dùng chung dữ liệu với Home (ảnh chụp offline). `focusTopicId`: Topic
 * cần mở khi vào từ Home.
 */
export function useRoadmapViewModel(focusTopicId: string | undefined) {
  const { home, roadmap, lesson } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const road = useSnapshotResource('roadmap', roadmap.snapshots, roadmap.getRoadmap);
  const summary = useSnapshotResource('home', home.snapshots, home.getSummary);
  // Tiến độ phiên dở trên máy (vòng tiến độ khi offline hoặc server chưa biết).
  const [local, setLocal] = useState<LocalProgress>({});
  const lessonIds = road.data ? road.data.topics.flatMap((t) => t.lessons.map((l) => l.lessonId)) : [];
  const idsKey = lessonIds.join(',');
  useFocusEffect(
    useCallback(() => {
      if (!userId || !idsKey) return;
      let active = true;
      void lesson.localProgress(userId, idsKey.split(',')).then((p) => active && setLocal(p));
      return () => {
        active = false;
      };
    }, [lesson, userId, idsKey]),
  );
  const topics = road.data ? orderedTopics(road.data).map((t) => topicView(t, local)) : null;

  // Người dùng mở/đóng thì ghi đè; mặc định mở Topic đang học và Topic được chọn từ Home.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [lastFocus, setLastFocus] = useState(focusTopicId);
  if (focusTopicId !== lastFocus) {
    setLastFocus(focusTopicId);
    if (focusTopicId) setOverrides((o) => ({ ...o, [focusTopicId]: true }));
  }
  const defaultId = road.data ? defaultExpandedTopic(road.data) : null;
  const isExpanded = (id: string) => overrides[id] ?? (id === focusTopicId || id === defaultId);

  // Một thẻ nổi mở tại một thời điểm; mặc định mở bài hiện tại của Topic đang học.
  const [openOverride, setOpenOverride] = useState<{ topicId: string; target: OpenTarget } | null | undefined>(undefined);
  const defaultOpen = (() => {
    const t = topics?.find((x) => x.topicId === defaultId);
    const cur = t?.lessons.find((l) => l.state === 'current');
    return t && cur ? { topicId: t.topicId, target: { kind: 'lesson' as const, lessonId: cur.lessonId } } : null;
  })();
  const open = openOverride === undefined ? defaultOpen : openOverride;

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
    openFor: (topicId: string): OpenTarget => (open && open.topicId === topicId ? open.target : null),
    setOpen: (topicId: string, target: OpenTarget) => setOpenOverride(target ? { topicId, target } : null),
  };
}
