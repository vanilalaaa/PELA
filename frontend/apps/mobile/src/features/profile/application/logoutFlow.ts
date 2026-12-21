/** Kết quả kiểm tra trước khi đăng xuất (BR-13): outbox trống, hoặc còn n bản ghi chưa đồng bộ. */
/** `count` null khi không đọc được outbox. */
export type LogoutCheck = { kind: 'clear' } | { kind: 'pending'; count: number | null; kinds?: PendingKinds };

/** Số bản ghi chờ theo loại: bài học, bài nghe, thử thách, báo lỗi ứng dụng. */
export interface PendingKinds {
  lesson: number;
  listening: number;
  challenge: number;
  report: number;
}

const KIND_ORDER = ['lesson', 'listening', 'challenge', 'report'] as const;

/** Các loại còn chờ (số > 0) theo thứ tự cố định, để dựng câu liệt kê. */
export function pendingParts(kinds: PendingKinds): { kind: keyof PendingKinds; count: number }[] {
  return KIND_ORDER.filter((k) => kinds[k] > 0).map((k) => ({ kind: k, count: kinds[k] }));
}

export interface LogoutDeps {
  online: boolean;
  /** Đếm bản ghi outbox còn chờ. */
  pendingCount: () => Promise<number>;
  /** Thử gửi outbox; lỗi từng bản ghi không ném ra ngoài. */
  syncPending: () => Promise<unknown>;
  /** Đếm theo loại, chỉ dùng để liệt kê trong câu cảnh báo; lỗi thì bỏ phần liệt kê. */
  pendingKinds?: () => Promise<PendingKinds>;
}

/**
 * Trước khi đăng xuất: có mạng thì đồng bộ outbox trước, rồi đếm lại. Còn bản ghi → cảnh báo mất kết quả.
 * Đồng bộ lỗi hoặc không đếm được thì coi như còn bản ghi (không cho đăng xuất "an toàn" sai).
 */
export async function prepareLogout({ online, pendingCount, syncPending, pendingKinds }: LogoutDeps): Promise<LogoutCheck> {
  if (online) await syncPending().catch(() => undefined);
  let count: number;
  try {
    count = await pendingCount();
  } catch {
    return { kind: 'pending', count: null };
  }
  if (count <= 0) return { kind: 'clear' };
  const kinds = pendingKinds ? await pendingKinds().catch(() => undefined) : undefined;
  return kinds ? { kind: 'pending', count, kinds } : { kind: 'pending', count };
}

/** Một nguồn outbox (Lesson, Listening…) với hai thao tác dùng khi đăng xuất. */
export interface OutboxSource {
  pendingCount: () => Promise<number>;
  syncPending: () => Promise<unknown>;
}

/**
 * Gộp nhiều outbox thành một cặp thao tác cho `prepareLogout` (BR-13): tổng số bản ghi chờ, đồng bộ từng nguồn
 * (lỗi một nguồn không chặn nguồn khác). Không đếm được một nguồn thì cả phép đếm lỗi → coi là còn bản ghi.
 */
export function combineOutboxes(sources: readonly OutboxSource[]): Pick<LogoutDeps, 'pendingCount' | 'syncPending'> {
  return {
    pendingCount: async () => (await Promise.all(sources.map((s) => s.pendingCount()))).reduce((a, b) => a + b, 0),
    syncPending: () => Promise.all(sources.map((s) => s.syncPending().catch(() => undefined))),
  };
}

/** Chủ sở hữu outbox theo từng tính năng, tên hàm đúng như use case tương ứng. */
export interface OutboxOwners {
  lesson: { pendingCount(userId: string): Promise<number>; syncPending(userId: string): Promise<unknown> };
  listening: { pendingCount(userId: string): Promise<number>; syncPending(userId: string): Promise<unknown> };
  challenge: { pendingCount(userId: string): Promise<number>; syncPending(userId: string): Promise<unknown> };
  /** Báo lỗi ứng dụng (`app_report`, UC-31). */
  settings: { pendingReportCount(userId: string): Promise<number>; syncPendingReports(userId: string): Promise<unknown> };
}

/**
 * Mọi outbox của learner phải rỗng trước khi đăng xuất hoặc xóa tài khoản (BR-13): Lesson, Listening, Challenge và báo lỗi
 * ứng dụng. Một nơi duy nhất để thêm nguồn mới, dùng cho Cài đặt, Hồ sơ và Xóa tài khoản.
 */
export function learnerOutboxes(userId: string, o: OutboxOwners): Pick<LogoutDeps, 'pendingCount' | 'syncPending' | 'pendingKinds'> {
  const combined = combineOutboxes([
    { pendingCount: () => o.lesson.pendingCount(userId), syncPending: () => o.lesson.syncPending(userId) },
    { pendingCount: () => o.listening.pendingCount(userId), syncPending: () => o.listening.syncPending(userId) },
    { pendingCount: () => o.challenge.pendingCount(userId), syncPending: () => o.challenge.syncPending(userId) },
    { pendingCount: () => o.settings.pendingReportCount(userId), syncPending: () => o.settings.syncPendingReports(userId) },
  ]);
  return {
    ...combined,
    pendingKinds: async () => {
      const [lesson, listening, challenge, report] = await Promise.all([
        o.lesson.pendingCount(userId),
        o.listening.pendingCount(userId),
        o.challenge.pendingCount(userId),
        o.settings.pendingReportCount(userId),
      ]);
      return { lesson, listening, challenge, report };
    },
  };
}
