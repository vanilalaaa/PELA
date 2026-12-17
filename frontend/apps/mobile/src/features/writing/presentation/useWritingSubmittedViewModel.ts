import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { hasMoreHistory, mergeHistoryPage, settleSubmittedDrafts, toWritingError } from '../application';
import type { HistoryList, HistoryState, LoadMoreState, WritingError } from '../application';

const PAGE_SIZE = 20;

const failed = (e: unknown, online: boolean): WritingError => (online ? toWritingError(e) : { kind: 'offline' });

/**
 * ViewModel tab "Bài đã nộp" của Luyện viết (FLOW-20, UC-10 A1; GET /practice/writing/history theo DTO tạm API-53):
 * mới nhất trước, tải trang tiếp khi cuộn tới cuối, xu hướng điểm và loại lỗi hay gặp do server tính. Mỗi lần quay lại
 * Luyện viết thì tải lại trang 1 (cả khi đang ở tab Đề bài, để đối chiếu bài chấm hỏng thành nháp, GAP-10);
 * tải lại lỗi mà đã có dữ liệu thì giữ dữ liệu và bật `stale`.
 *
 * @param onDraftsRestored gọi khi có bài chấm hỏng vừa được tạo lại thành nháp (Hub tải lại danh sách nháp).
 */
export function useWritingSubmittedViewModel(onDraftsRestored?: () => void) {
  const { writing, writingDrafts } = useUseCases();
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);
  const [state, setState] = useState<HistoryState>({ kind: 'loading' });
  const [stale, setStale] = useState(false);
  const [more, setMore] = useState<LoadMoreState>('idle');
  const last = useRef<HistoryList | null>(null);
  // Chỉ nhận phản hồi của lần tải mới nhất (tải lại trang 1 khi đang tải thêm).
  const requestId = useRef(0);
  const loadingMore = useRef(false);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    loadingMore.current = false;
    try {
      const page = await writing.getHistory({ page: 1, limit: PAGE_SIZE });
      // Bài chấm hỏng mà người học đã rời màn Đang chấm: tạo lại nháp trên máy (GAP-10).
      if (userId) {
        void settleSubmittedDrafts(writingDrafts, userId, page.items).then((n) => {
          if (n > 0) onDraftsRestored?.();
        });
      }
      if (id !== requestId.current) return;
      const data = mergeHistoryPage(null, page);
      last.current = data;
      setState({ kind: 'ready', data });
      setStale(false);
      setMore('idle');
    } catch (e) {
      if (id !== requestId.current) return;
      if (last.current) setStale(true);
      else setState({ kind: 'error', error: failed(e, online) });
    }
  }, [writing, writingDrafts, userId, online, onDraftsRestored]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const loadMore = useCallback(async () => {
    const current = last.current;
    if (!current || !hasMoreHistory(current) || loadingMore.current) return;
    loadingMore.current = true;
    const id = requestId.current;
    setMore('loading');
    try {
      const page = await writing.getHistory({ page: current.page + 1, limit: current.limit });
      if (id !== requestId.current) return;
      const data = mergeHistoryPage(current, page);
      last.current = data;
      setState({ kind: 'ready', data });
      setMore('idle');
    } catch {
      if (id === requestId.current) setMore('failed');
    } finally {
      if (id === requestId.current) loadingMore.current = false;
    }
  }, [writing]);

  const retry = useCallback(() => {
    if (!last.current) setState({ kind: 'loading' });
    void load();
  }, [load]);

  return {
    state,
    stale,
    online,
    more,
    hasMore: state.kind === 'ready' && hasMoreHistory(state.data),
    loadMore,
    retry,
  };
}
