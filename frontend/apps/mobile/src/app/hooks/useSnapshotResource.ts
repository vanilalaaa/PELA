import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { onlineManager } from '@tanstack/react-query';
import { create } from 'zustand';
import {
  INITIAL_SNAPSHOT_STATE,
  refreshWithSnapshot,
  showsStaleNotice,
  type SnapshotState,
  type SnapshotStore,
} from '../../core/application/snapshot';
import { createRefreshGate, dataVersion, shouldAutoRefresh } from '../../core/application/autoRefresh';
import { useSession } from '../session/sessionStore';
import { useOnlineStatus } from './useOnlineStatus';

/** Trạng thái dùng chung giữa các màn (Home và Roadmap cùng đọc tổng quan), theo khoá `<tên>:<userId>`. */
const useResourceCache = create<{
  states: Record<string, SnapshotState<unknown>>;
  set: (key: string, state: SnapshotState<unknown>) => void;
}>((set) => ({
  states: {},
  set: (key, state) => set((s) => ({ states: { ...s.states, [key]: state } })),
}));

const inflight = new Map<string, Promise<void>>();
/** Lần tải thành công gần nhất theo khóa: focus hay app về từ nền ngay sau đó thì không tải lại. */
const gate = createRefreshGate();

/** Chỉ dùng trong test và khi đăng xuất: bỏ trạng thái đang giữ trong bộ nhớ. */
export function resetSnapshotResources() {
  useResourceCache.setState({ states: {} });
  inflight.clear();
  gate.forget();
}

/** Sửa dữ liệu đang giữ của các tài nguyên `names` của một người học (vd. thay tổng chuẩn sau sync push); chưa có thì bỏ qua. */
export function patchSnapshotResources(names: readonly string[], userId: string, fn: (data: unknown) => unknown) {
  const { states, set } = useResourceCache.getState();
  for (const name of names) {
    const key = `${name}:${userId}`;
    const state = states[key];
    if (!state || state.data === null) continue;
    const data = fn(state.data);
    if (data !== state.data) set(key, { ...state, data });
  }
}

/**
 * Dữ liệu màn có ảnh chụp offline: lần đầu hiện ảnh chụp rồi làm mới; mỗi lần vào màn và mỗi lần app quay về từ nền (khi màn
 * đang hiện) làm mới lại, trừ khi vừa tải xong trong `AUTO_REFRESH_MIN_INTERVAL_MS` và ảnh chụp chưa bị xóa; có mạng trở lại
 * thì làm mới nếu đang hiện dữ liệu cũ hoặc lỗi. Trong lúc làm mới vẫn hiện dữ liệu đang có. Nhiều màn cùng khoá dùng chung
 * một lần tải. `refresh` trả về là làm mới chủ động, không bị giới hạn.
 */
export function useSnapshotResource<T>(name: string, store: SnapshotStore<T>, fetch: () => Promise<T>) {
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const key = `${name}:${userId ?? '-'}`;
  const state = (useResourceCache((s) => s.states[key]) ?? INITIAL_SNAPSHOT_STATE) as SnapshotState<T>;
  const latest = useRef({ store, fetch, userId, key });
  latest.current = { store, fetch, userId, key };

  const refresh = useCallback((): Promise<void> => {
    const { store: st, fetch: f, userId: uid, key: k } = latest.current;
    const running = inflight.get(k);
    if (running) return running;
    const current = (useResourceCache.getState().states[k]?.data ?? null) as T | null;
    const since = dataVersion();
    const p = refreshWithSnapshot<T>({
      userId: uid,
      store: st,
      fetch: f,
      online: onlineManager.isOnline(),
      current,
      emit: (s) => useResourceCache.getState().set(k, s as SnapshotState<unknown>),
    })
      .then(() => {
        // Chỉ tính là đã tải khi có dữ liệu server lần này (không phải ảnh chụp cũ, không lỗi).
        const s = useResourceCache.getState().states[k];
        if (s && !s.stale && s.error === null) gate.markLoaded(k, since);
      })
      .finally(() => inflight.delete(k));
    inflight.set(k, p);
    return p;
  }, []);

  const autoRefresh = useCallback(async (): Promise<void> => {
    const { store: st, userId: uid, key: k } = latest.current;
    const cleared = async () => (uid ? (await st.load(uid)) === null : true);
    if (await shouldAutoRefresh(gate.isFresh(k), cleared)) await refresh();
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      void autoRefresh();
      // Chỉ nghe khi màn đang hiện: màn bị che sẽ làm mới khi được focus lại.
      const sub = AppState.addEventListener('change', (next) => {
        if (next === 'active') void autoRefresh();
      });
      return () => sub.remove();
    }, [autoRefresh]),
  );

  // Có mạng lại: làm mới nếu đang hiện dữ liệu cũ hoặc đang báo lỗi.
  const needsRetry = state.stale || state.error !== null;
  useEffect(() => {
    if (online && needsRetry && !state.loading) void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  return { ...state, stale: showsStaleNotice(state), online, refresh };
}
