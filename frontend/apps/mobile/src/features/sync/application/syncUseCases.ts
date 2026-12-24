import { prefetchLessons, type LessonPrefetchDeps } from './lessonPrefetch';
import { pushOutbox, type SyncPushDeps } from './syncPush';
import type { SyncCanonical } from './syncPushTypes';
import type { SyncRejectionStore } from './syncRejections';
import { pullChanges, type ProtectedIds, type SyncLocalStore } from './syncPull';
import type { SyncPullSource } from './syncPullTypes';
import { createSyncWorker, type SyncWorker } from './syncWorker';

export interface SyncUseCases {
  worker: SyncWorker;
  /** Bản ghi bị từ chối hẳn chờ báo người học. */
  rejections: SyncRejectionStore;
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
      if (deps.push) {
        const pushed = await pushOutbox(deps.push, userId);
        if (pushed.canonical && deps.onCanonical) deps.onCanonical(userId, pushed.canonical);
      }
      await pullChanges({ source: deps.source, store: deps.store, protectedIds: deps.protectedIds }, userId);
      if (deps.lessons) await prefetchLessons(deps.lessons, userId).catch(() => 0);
    },
  });
  return { worker, rejections: deps.rejections };
}
