import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useRefreshOnFocus } from '../../../app/hooks/useRefreshOnFocus';
import { useUseCases } from '../../../app/UseCasesContext';
import type { LoadError } from '../../../core/application/snapshot';
import { applyInboxRefresh, mergeNotificationPages } from '../application/notificationContent';
import { NOTIFICATIONS_PAGE_SIZE } from '../application/settingsUseCases';
import type { AppNotification } from '../application/types';

type Status = 'loading' | 'ready' | LoadError;

/**
 * ViewModel hộp thư thông báo (GAP-14, UC-27 A1: hộp thư vẫn có thông báo khi tắt push): phân trang 20/trang,
 * chạm thông báo thì đánh dấu đã đọc, "Đọc tất cả" đánh dấu mọi thông báo. Đánh dấu đọc lỗi thì giữ trạng thái cũ và báo.
 * Vào lại màn, app quay về từ nền hoặc push đến lúc đang mở màn thì tải lại trang đầu mà vẫn giữ danh sách đang hiện
 * (`applyInboxRefresh`). Đã tải thêm trang mà có thông báo mới thì hiện nút; bấm thì tải lại trang đầu (`showNewer`).
 */
export function useNotificationInboxViewModel(onActionFailed: () => void) {
  const { settings, push } = useUseCases();
  const online = useOnlineStatus();
  const [status, setStatus] = useState<Status>('loading');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasNewer, setHasNewer] = useState(false);
  const [loadingNewer, setLoadingNewer] = useState(false);
  const pageRef = useRef(1);
  // Giá trị mới nhất cho lần tải lại (gọi từ focus/app về từ nền/push, ngoài vòng render).
  const latest = useRef({ status, items, total, hasNewer });
  useEffect(() => {
    latest.current = { status, items, total, hasNewer };
  }, [status, items, total, hasNewer]);

  const failure = useCallback((e: unknown): LoadError => {
    const code = (e as { code?: string } | null)?.code;
    return !online ? 'offline' : code === 'NETWORK_ERROR' || code === 'TIMEOUT' ? 'network' : 'unknown';
  }, [online]);

  const load = useCallback(async (): Promise<boolean> => {
    // Chưa có danh sách (lần đầu, đang báo lỗi): hiện trạng thái đang tải. Đã có thì tải ngầm, không nháy trắng.
    const first = latest.current.status !== 'ready';
    if (first) setStatus('loading');
    try {
      const page = await settings.listNotifications(1, NOTIFICATIONS_PAGE_SIZE);
      const { items: shown, total: shownTotal, hasNewer: newer } = latest.current;
      const next = first
        ? { items: page.items, total: page.total, unread: page.unreadCount, pages: 1, hasNewer: false }
        : applyInboxRefresh({ items: shown, total: shownTotal, unread: 0, pages: pageRef.current, hasNewer: newer }, page);
      pageRef.current = next.pages;
      setItems(next.items);
      setTotal(next.total);
      setUnread(next.unread);
      setHasNewer(next.hasNewer);
      setStatus('ready');
      return true;
    } catch (e) {
      // Tải ngầm lỗi thì giữ danh sách đang hiện.
      if (first) setStatus(failure(e));
      return false;
    }
  }, [settings, failure]);

  const { refresh } = useRefreshOnFocus(load);

  // Push đến lúc đang mở hộp thư: tải lại trang đầu ngay.
  useFocusEffect(useCallback(() => push.onInboxPush(() => void refresh()), [push, refresh]));

  /** Nút "Có thông báo mới": tải lại trang đầu, thay danh sách, ẩn nút. Trả `true` khi xong để màn cuộn lên đầu. */
  const showNewer = useCallback(async (): Promise<boolean> => {
    if (loadingNewer) return false;
    setLoadingNewer(true);
    try {
      const page = await settings.listNotifications(1, NOTIFICATIONS_PAGE_SIZE);
      pageRef.current = 1;
      setItems(page.items);
      setTotal(page.total);
      setUnread(page.unreadCount);
      setHasNewer(false);
      return true;
    } catch {
      onActionFailed();
      return false;
    } finally {
      setLoadingNewer(false);
    }
  }, [settings, loadingNewer, onActionFailed]);

  const loadMore = useCallback(() => {
    if (loadingMore || items.length >= total) return;
    setLoadingMore(true);
    const next = pageRef.current + 1;
    settings.listNotifications(next, NOTIFICATIONS_PAGE_SIZE).then(
      (page) => {
        pageRef.current = next;
        setItems((cur) => mergeNotificationPages(cur, page.items));
        setTotal(page.total);
        setUnread(page.unreadCount);
        setLoadingMore(false);
      },
      () => {
        setLoadingMore(false);
        onActionFailed();
      },
    );
  }, [settings, items.length, total, loadingMore, onActionFailed]);

  const markRead = useCallback(
    (id: string) => {
      const target = items.find((n) => n.notificationId === id);
      if (!target || target.readAt) return;
      const stamp = new Date().toISOString();
      setItems((cur) => cur.map((n) => (n.notificationId === id ? { ...n, readAt: stamp } : n)));
      setUnread((u) => Math.max(0, u - 1));
      settings.markNotificationsRead({ ids: [id] }).then(
        (count) => setUnread(count),
        () => {
          setItems((cur) => cur.map((n) => (n.notificationId === id ? { ...n, readAt: null } : n)));
          setUnread((u) => u + 1);
          onActionFailed();
        },
      );
    },
    [settings, items, onActionFailed],
  );

  const markAllRead = useCallback(() => {
    const before = { items, unread };
    const stamp = new Date().toISOString();
    setItems((cur) => cur.map((n) => (n.readAt ? n : { ...n, readAt: stamp })));
    setUnread(0);
    settings.markNotificationsRead({ all: true }).then(
      (count) => setUnread(count),
      () => {
        setItems(before.items);
        setUnread(before.unread);
        onActionFailed();
      },
    );
  }, [settings, items, unread, onActionFailed]);

  return { status, items, unread, hasMore: items.length < total, loadingMore, loadMore, hasNewer, loadingNewer, showNewer, markRead, markAllRead, retry: () => void refresh(), online };
}
