import { prefetchLessons, type LessonPrefetchDeps } from './lessonPrefetch';
import { SyncUserChangedError, pushOutbox, type SyncPushDeps } from './syncPush';
import type { SyncCanonical } from './syncPushTypes';
import type { SyncRejectionStore } from './syncRejections';
import { pullChanges, withDailyGoal, type ProtectedIds, type SyncLocalStore } from './syncPull';
import type { SyncConfig, SyncPullSource } from './syncPullTypes';
import { createSyncWorker, type SyncWorker } from './syncWorker';

export interface SyncUseCases {
  worker: SyncWorker;
  /** Bản ghi bị từ chối hẳn chờ báo người học. */
  rejections: SyncRejectionStore;
  /** Ghi mục tiêu phút học vào config trên máy (sau khi sửa Hồ sơ học tập); lần kéo sau đè bằng config server. */
  setLocalDailyGoal(userId: string, minutes: SyncConfig['values']['dailyGoalMinutes']): Promise<void>;
}

export interface SyncUseCaseDeps {
  source: SyncPullSource;
  store: SyncLocalStore;
  now: () => number;
  isOnline: () => boolean;
  protectedIds?: (userId: string) => Promise<ProtectedIds>;
  /** Tải sẵn Lesson sau khi kéo; lỗi không làm hỏng lần đồng bộ. */
  lessons?: LessonPrefetchDeps;
  /** Gửi outbox qua `POST /sync/push` trước khi kéo. */
  push?: SyncPushDeps;
  /** Tổng chuẩn của server sau push (BR-23): thay số tạm trên Home, Hồ sơ. */
  onCanonical?: (userId: string, canonical: SyncCanonical) => void;
  rejections: SyncRejectionStore;
  /** Người học còn đăng nhập (SEC-4): đổi tài khoản giữa lượt thì dừng push, pull, tải sẵn và không áp tổng chuẩn. */
  isCurrentUser?: (userId: string) => boolean;
}

/**
 * UC-14: mỗi lần đồng bộ gửi outbox trước (server ghi kết quả), rồi kéo thay đổi về máy (đã gồm kết quả vừa ghi), rồi tải sẵn
 * Lesson. Push lỗi cả lô (mạng, 5xx) thì dừng: outbox còn nguyên, lần sau gửi lại.
 */
export function createSyncUseCases(deps: SyncUseCaseDeps): SyncUseCases {
  const worker = createSyncWorker({
    now: deps.now,
    isOnline: deps.isOnline,
    runOnce: async (userId) => {
      const isCurrentUser = deps.isCurrentUser;
      const ensureUser = () => {
        if (isCurrentUser && !isCurrentUser(userId)) throw new SyncUserChangedError();
      };
      if (deps.push) {
        const pushed = await pushOutbox({ ...deps.push, isCurrentUser: deps.push.isCurrentUser ?? isCurrentUser }, userId);
        ensureUser();
        if (pushed.canonical && deps.onCanonical) deps.onCanonical(userId, pushed.canonical);
      }
      await pullChanges({ source: deps.source, store: deps.store, protectedIds: deps.protectedIds, isCurrentUser }, userId);
      ensureUser();
      if (deps.lessons) await prefetchLessons({ ...deps.lessons, isCurrentUser }, userId).catch(() => 0);
    },
  });
  return {
    worker,
    rejections: deps.rejections,
    async setLocalDailyGoal(userId, minutes) {
      const next = withDailyGoal(await deps.store.readState(), userId, minutes);
      if (next && deps.store.writeState) await deps.store.writeState(next);
    },
  };
}
