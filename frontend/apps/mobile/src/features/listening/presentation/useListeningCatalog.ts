import { useCallback, useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useRefreshOnFocus } from '../../../app/hooks/useRefreshOnFocus';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import type { LoadError } from '../../../core/application/snapshot';
import { toListeningError } from '../application';
import type { CefrLevel, ListeningClipSummary, ListeningTopic, Loaded } from '../application';

export type CatalogState<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; data: T; stale: boolean }
  | { kind: 'error'; error: LoadError };

function useCatalog<T>(fetcher: ((userId: string, level: CefrLevel) => Promise<Loaded<T>>) | null) {
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);
  const level = useLevel();
  const [state, setState] = useState<CatalogState<T>>({ kind: 'loading' });
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async (): Promise<boolean> => {
    if (!fetcher || !userId || !level) {
      setState({ kind: 'error', error: 'unknown' });
      return false;
    }
    try {
      const r = await fetcher(userId, level);
      setState({ kind: 'ready', data: r.data, stale: r.stale });
      return !r.stale;
    } catch (e) {
      const kind = toListeningError(e).kind;
      const error = kind === 'network' ? (online ? 'network' : 'offline') : 'unknown';
      // Đã có danh sách thì tải lại lỗi vẫn giữ, chỉ đánh dấu là dữ liệu cũ.
      setState((s) => (s.kind === 'ready' ? { ...s, stale: true } : { kind: 'error', error }));
      return false;
    }
  }, [fetcher, userId, level, online]);

  // Tải lại khi màn lấy lại tiêu điểm hoặc app về từ nền: số sao tốt nhất đổi sau khi làm xong một bài.
  useRefreshOnFocus(load);

  const retry = useCallback(async () => {
    setRetrying(true);
    await load();
    setRetrying(false);
  }, [load]);

  return { state, retry, retrying, online };
}

function useLevel(): CefrLevel | null {
  return useSession((s) => s.me?.cefrLevel ?? null);
}

/** 37 Chủ đề nghe (UC-11): danh sách chủ đề theo trình độ hiện tại. */
export function useListeningTopicsViewModel() {
  const { listening } = useUseCases();
  const fetcher = useCallback((userId: string, level: CefrLevel) => listening.listTopics(userId, level), [listening]);
  return useCatalog<ListeningTopic[]>(fetcher);
}

/** Danh sách bài nghe trong một chủ đề; tải sẵn nội dung và audio trong nền để nghe offline. */
export function useListeningClipsViewModel(topic: string) {
  const { listening } = useUseCases();
  const fetcher = useCallback(
    async (userId: string, level: CefrLevel) => {
      const r = await listening.listClips(userId, topic, level);
      if (!r.stale) void listening.prefetchClips(userId, r.data.map((c: ListeningClipSummary) => c.clipId)).catch(() => undefined);
      return r;
    },
    [listening, topic],
  );
  return useCatalog<ListeningClipSummary[]>(fetcher);
}
