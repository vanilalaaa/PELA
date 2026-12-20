import { useCallback, useEffect, useState } from 'react';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import type { LoadError } from '../../../core/application/snapshot';

type State<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; kind: LoadError };

/** Nội dung đọc từ server, không lưu máy (Giới thiệu, Trợ giúp): tải, lỗi, offline; thử lại được. */
export function useRemoteContent<T>(load: () => Promise<T>) {
  const online = useOnlineStatus();
  const [state, setState] = useState<State<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    load().then(
      (data) => active && setState({ status: 'ready', data }),
      (e: unknown) => {
        if (!active) return;
        const code = (e as { code?: string } | null)?.code;
        setState({ status: 'error', kind: !online ? 'offline' : code === 'NETWORK_ERROR' || code === 'TIMEOUT' ? 'network' : 'unknown' });
      },
    );
    return () => {
      active = false;
    };
    // `load` đổi theo từng lần render của màn; chỉ tải lại khi thử lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  return { state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}
