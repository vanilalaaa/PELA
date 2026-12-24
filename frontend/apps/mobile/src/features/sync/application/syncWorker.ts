/**
 * Worker đồng bộ (UC-14 luồng chính, Offline.Sync.Trigger): chạy khi mở app, khi có mạng lại, mỗi 5 phút khi app đang mở
 * và có mạng, và khi người học kéo để làm mới. Không chạy chồng: lời gọi trong lúc đang chạy chờ lần đang chạy, rồi chạy
 * thêm đúng một lần nếu lời gọi đó đến từ trigger mới (để thay đổi vừa có không phải chờ 5 phút).
 */

export const SYNC_INTERVAL_MS = 5 * 60_000;

export type SyncTrigger = 'appOpen' | 'reconnect' | 'interval' | 'foreground' | 'manual';

/** Lỗi của lần chạy gần nhất, theo nhóm để màn Cài đặt hiển thị. */
export type SyncFailure = 'offline' | 'server' | 'onboarding' | 'unknown';

export interface SyncWorkerStatus {
  running: boolean;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  /** null khi lần chạy gần nhất thành công. */
  lastFailure: SyncFailure | null;
}

export interface SyncWorkerDeps {
  /** Một lần đồng bộ đủ bước (bước này: chỉ pull). */
  runOnce(userId: string): Promise<void>;
  now(): number;
  isOnline(): boolean;
}

export interface SyncWorker {
  /** Người học đang đăng nhập (đã xong onboarding); null thì không chạy. */
  setUser(userId: string | null): void;
  request(trigger: SyncTrigger): Promise<void>;
  status(): SyncWorkerStatus;
  subscribe(listener: (status: SyncWorkerStatus) => void): () => void;
}

export function classifySyncFailure(error: unknown): SyncFailure {
  const e = error as { status?: unknown; code?: unknown } | null;
  if (e?.status === 409 && e.code === 'ONBOARDING_INCOMPLETE') return 'onboarding';
  if (typeof e?.status !== 'number') return 'unknown';
  return e.status === 0 ? 'offline' : 'server';
}

const IDLE: SyncWorkerStatus = { running: false, lastSuccessAt: null, lastFailureAt: null, lastFailure: null };

export function createSyncWorker(deps: SyncWorkerDeps): SyncWorker {
  let userId: string | null = null;
  let status = IDLE;
  let running: Promise<void> | null = null;
  let again = false;
  const listeners = new Set<(s: SyncWorkerStatus) => void>();
  const update = (next: Partial<SyncWorkerStatus>) => {
    status = { ...status, ...next };
    listeners.forEach((l) => l(status));
  };

  async function loop(): Promise<void> {
    do {
      again = false;
      const user = userId;
      if (!user || !deps.isOnline()) break;
      update({ running: true });
      try {
        await deps.runOnce(user);
        if (user === userId) update({ lastSuccessAt: deps.now(), lastFailure: null });
      } catch (error) {
        if (user === userId) update({ lastFailureAt: deps.now(), lastFailure: classifySyncFailure(error) });
      }
    } while (again);
    update({ running: false });
  }

  return {
    setUser(next) {
      if (next === userId) return;
      userId = next;
      status = { ...IDLE, running: status.running };
      listeners.forEach((l) => l(status));
    },
    request() {
      if (!userId || !deps.isOnline()) return running ?? Promise.resolve();
      if (running) {
        again = true;
        return running;
      }
      running = loop().finally(() => {
        running = null;
      });
      return running;
    },
    status: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
