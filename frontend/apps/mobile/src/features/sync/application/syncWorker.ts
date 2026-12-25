/**
 * Worker đồng bộ (UC-14 luồng chính, Offline.Sync.Trigger): chạy khi mở app, khi có mạng lại, mỗi 5 phút khi app đang mở
 * và có mạng, và khi người học kéo để làm mới. Không chạy chồng: lời gọi trong lúc đang chạy chờ lần đang chạy, rồi chạy
 * thêm đúng một lần nếu lời gọi đó đến từ trigger mới (để thay đổi vừa có không phải chờ 5 phút).
 */

export const SYNC_INTERVAL_MS = 5 * 60_000;
/** Lượt đồng bộ thất bại (mạng chưa ổn, chưa tới được backend): thử lại sau các khoảng này rồi mới chờ chu kỳ 5 phút. */
export const SYNC_RETRY_DELAYS_MS = [5_000, 15_000, 30_000] as const;

export type SyncTrigger = 'appOpen' | 'reconnect' | 'interval' | 'foreground' | 'manual' | 'retry';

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
  /** Hẹn giờ cho lượt thử lại; trả hàm hủy. Mặc định `setTimeout`. */
  schedule?(run: () => void, delayMs: number): () => void;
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
  const schedule = deps.schedule ?? ((run, ms) => {
    const t = setTimeout(run, ms);
    return () => clearTimeout(t);
  });
  /** Số lần đã thử lại liên tiếp sau thất bại; về 0 khi thành công hoặc đổi người học. */
  let retries = 0;
  let cancelRetry: (() => void) | null = null;
  const clearRetry = () => {
    cancelRetry?.();
    cancelRetry = null;
  };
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
        if (user === userId) {
          retries = 0;
          clearRetry();
          update({ lastSuccessAt: deps.now(), lastFailure: null });
        }
      } catch (error) {
        if (user === userId) {
          const failure = classifySyncFailure(error);
          update({ lastFailureAt: deps.now(), lastFailure: failure });
          // Chưa xong onboarding thì thử lại cũng vô ích; còn lại hẹn một lượt thử lại (không chồng: chỉ một hẹn giờ).
          if (failure !== 'onboarding' && !again && retries < SYNC_RETRY_DELAYS_MS.length && !cancelRetry) {
            const delay = SYNC_RETRY_DELAYS_MS[retries]!;
            retries += 1;
            cancelRetry = schedule(() => {
              cancelRetry = null;
              if (user === userId) void request('retry');
            }, delay);
          }
        }
      }
    } while (again);
    update({ running: false });
  }

  function request(_trigger: SyncTrigger): Promise<void> {
    if (!userId || !deps.isOnline()) return running ?? Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    running = loop().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    setUser(next) {
      if (next === userId) return;
      userId = next;
      retries = 0;
      clearRetry();
      status = { ...IDLE, running: status.running };
      listeners.forEach((l) => l(status));
    },
    request,
    status: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
