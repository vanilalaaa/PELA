import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSession } from '../../../app/session/sessionStore';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { givenName } from '../../../core/ui/logic/display';
import { challengeCard, dayPart, overallPercent, visibleSkills, withLocalProgress, type LocalChallengeProgress } from '../application/homeUseCases';
import { localDay } from '../../challenge/application/challengeSession';
import { orderedTopics, topicView } from '../../roadmap/application/roadmapUseCases';

/**
 * ViewModel 16 Home (SRS 4.2.3, USE-2). Dữ liệu Home và Roadmap có ảnh chụp offline (dùng chung với 17
 * Roadmap). Mọi số do server tính; VM chỉ chọn cách hiển thị.
 */
export function useHomeViewModel() {
  const { home, roadmap, lesson, settings, sync, push, challenge } = useUseCases();
  const summary = useSnapshotResource('home', home.snapshots, home.getSummary);
  const road = useSnapshotResource('roadmap', roadmap.snapshots, roadmap.getRoadmap);
  const fullName = useSession((s) => s.me?.fullName ?? null);
  // Ảnh đại diện của tài khoản (URL ký tạm của `/me`, cập nhật khi hồ sơ tải mới); lỗi hoặc hết hạn thì Avatar hiện chữ cái đầu.
  const avatarUrl = useSession((s) => s.me?.avatarUrl ?? null);
  const userId = useSession((s) => s.me?.userId ?? null);
  // Giờ máy cho lời chào và ngày; cập nhật mỗi lần vào màn.
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => setNow(new Date()), []));

  // Số thông báo chưa đọc trên chuông; lỗi thì ẩn số, không chặn Home. Lấy lại khi vào màn, khi app quay lại từ nền và khi
  // có thông báo của hộp thư đến lúc đang ở Home (push không làm màn focus lại).
  const [unread, setUnread] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = () =>
        settings.listNotifications(1, 1).then(
          (page) => active && setUnread(page.unreadCount),
          () => active && setUnread(0),
        );
      void load();
      const offPush = push.onInboxPush(() => void load());
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') void load();
      });
      return () => {
        active = false;
        offPush();
        sub.remove();
      };
    }, [settings, push]),
  );

  // Phiên Thử thách hôm nay đang làm dở trên máy: server chỉ biết tiến độ khi phiên được nộp, nên đọc bản lưu mỗi lần vào màn
  // (kể cả khi quay lại từ màn Thử thách) để thẻ hiện "Còn N câu" (GAP-152). Không gọi API.
  const [localChallenge, setLocalChallenge] = useState<LocalChallengeProgress | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (userId) {
        void challenge.localProgress(userId).then(
          (p) => active && setLocalChallenge(p),
          () => active && setLocalChallenge(null),
        );
      }
      return () => {
        active = false;
      };
    }, [challenge, userId]),
  );

  // Bài Thử thách chờ gửi vừa có kết quả (đồng bộ lúc đang ở Trang chủ, màn không focus lại): đọc lại bản lưu và tải lại thẻ từ
  // server, để thẻ bỏ "Sao chờ đồng bộ" và hiện số sao server trả (như màn Luyện tập).
  const refreshSummary = summary.refresh;
  useEffect(
    () =>
      challenge.onSettled(() => {
        if (userId) void challenge.localProgress(userId).then(setLocalChallenge, () => setLocalChallenge(null));
        void refreshSummary();
      }),
    [challenge, userId, refreshSummary],
  );

  const data = summary.data;
  // Tải sẵn bài "Tiếp tục học" (nội dung + audio) khi có mạng, để học được offline.
  const continueId = data?.continueLesson?.lessonId ?? null;
  useEffect(() => {
    if (userId && continueId && summary.online && !summary.loading && !summary.stale) void lesson.prefetch(userId, continueId);
  }, [lesson, userId, continueId, summary.online, summary.loading, summary.stale]);
  const topics = road.data ? orderedTopics(road.data).map((t) => topicView(t)) : null;
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    // Kéo để làm mới cũng là một trigger đồng bộ (UC-14); không chờ để vòng xoay không kéo dài theo.
    void sync.worker.request('manual');
    await Promise.all([summary.refresh(), road.refresh()]);
    setRefreshing(false);
  };

  const status: 'loading' | 'ready' | 'empty' | 'offline' | 'network' | 'unknown' = data
    ? visibleSkills(data).length === 0 && (topics?.length ?? 0) === 0
      ? 'empty'
      : 'ready'
    : summary.loading
      ? 'loading'
      : (summary.error ?? 'unknown');

  return {
    status,
    online: summary.online,
    stale: !summary.loading && !road.loading && (summary.stale || road.stale),
    refreshing,
    refresh,
    unread,
    name: givenName(fullName),
    initialSource: fullName ?? '',
    avatarUrl,
    dayPart: dayPart(now.getHours()),
    now,
    summary: data,
    /** Tổng quan server trả (API-79); null: cấp chưa có Topic hoặc ảnh chụp cũ chưa có trường này → ẩn vòng tiến độ. */
    overallPercent: data ? overallPercent(data) : null,
    skills: data ? visibleSkills(data) : [],
    challenge: data ? challengeCard({ ...data, challenge: withLocalProgress(data.challenge, localChallenge, localDay(now)) }) : null,
    continueLesson: data?.continueLesson ?? null,
    topics,
  };
}
