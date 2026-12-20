import { useCallback, useEffect, useRef, useState } from 'react';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useUseCases } from '../../../app/UseCasesContext';
import type { LoadError } from '../../../core/application/snapshot';
import { mergeNotificationPages } from '../application/notificationContent';
import { NOTIFICATIONS_PAGE_SIZE } from '../application/settingsUseCases';
import type { AppNotification } from '../application/types';

type Status = 'loading' | 'ready' | LoadError;

/**
 * ViewModel hộp thư thông báo (GAP-14, UC-27 A1: hộp thư vẫn có thông báo khi tắt push): phân trang 20/trang,
 * chạm thông báo thì đánh dấu đã đọc, "Đọc tất cả" đánh dấu mọi thông báo. Đánh dấu đọc lỗi thì giữ trạng thái cũ và báo.
 */
export function useNotificationInboxViewModel(onActionFailed: () => void) {
  const { settings } = useUseCases();
  const online = useOnlineStatus();
  const [status, setStatus] = useState<Status>('loading');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const pageRef = useRef(1);

  const failure = useCallback((e: unknown): LoadError => {
    const code = (e as { code?: string } | null)?.code;
    return !online ? 'offline' : code === 'NETWORK_ERROR' || code === 'TIMEOUT' ? 'network' : 'unknown';
  }, [online]);

  const load = useCallback(() => {
    setStatus('loading');
    pageRef.current = 1;
    settings.listNotifications(1, NOTIFICATIONS_PAGE_SIZE).then(
      (page) => {
        setItems(page.items);
        setTotal(page.total);
        setUnread(page.unreadCount);
        setStatus('ready');
      },
      (e: unknown) => setStatus(failure(e)),
    );
  }, [settings, failure]);

  useEffect(() => {
    load();
    // Tải một lần khi mở màn; thử lại gọi `load` trực tiếp.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  return { status, items, unread, hasMore: items.length < total, loadingMore, loadMore, markRead, markAllRead, retry: load, online };
}
