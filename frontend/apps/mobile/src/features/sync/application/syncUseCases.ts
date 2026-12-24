import { prefetchLessons, type LessonPrefetchDeps } from './lessonPrefetch';
import { pullChanges, type ProtectedIds, type SyncLocalStore } from './syncPull';
import type { SyncPullSource } from './syncPullTypes';
import { createSyncWorker, type SyncWorker } from './syncWorker';

export interface SyncUseCases {
  worker: SyncWorker;
}

export interface SyncUseCaseDeps {
  source: SyncPullSource;
  store: SyncLocalStore;
  now: () => number;
  isOnline: () => boolean;
  protectedIds?: (userId: string) => Promise<ProtectedIds>;
  /** Tải sẵn Lesson sau khi kéo; lỗi không làm hỏng lần đồng bộ. */
  lessons?: LessonPrefetchDeps;
}

/** UC-14: mỗi lần đồng bộ kéo thay đổi về máy rồi tải sẵn Lesson. Gửi outbox qua `POST /sync/push` nối ở bước sau; tới lúc đó mỗi outbox tự gửi. */
export function createSyncUseCases(deps: SyncUseCaseDeps): SyncUseCases {
  const worker = createSyncWorker({
    now: deps.now,
    isOnline: deps.isOnline,
    runOnce: async (userId) => {
      await pullChanges({ source: deps.source, store: deps.store, protectedIds: deps.protectedIds }, userId);
      if (deps.lessons) await prefetchLessons(deps.lessons, userId).catch(() => 0);
    },
  });
  return { worker };
}
