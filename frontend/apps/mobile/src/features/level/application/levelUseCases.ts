import type { CefrLevel } from '../../../domain/types';
import { clockOffsetMs, remainingMs } from '../../../core/application/countdown';
import type { LevelProgressStore, LevelRepository } from './LevelRepository';
import { mergeWithServer, parseLevelUpProgress, toSubmitAnswers, type LevelUpProgress } from './levelUpProgress';
import { COOLDOWN_ACTIVE, INVALID_TARGET_LEVEL, LEVEL_UP_CONFLICT, LEVEL_UP_UNAVAILABLE, type LevelOverview, type LevelUpResult } from './types';

const ORDER: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export type LevelChangeKind = 'same' | 'up' | 'down';

/** Lên hay xuống so với cấp hiện tại: lên phải thi Level-Up Test, xuống thì không (BR-28). */
export function levelChangeKind(current: CefrLevel, target: CefrLevel): LevelChangeKind {
  const diff = ORDER.indexOf(target) - ORDER.indexOf(current);
  return diff === 0 ? 'same' : diff > 0 ? 'up' : 'down';
}

/** Số bậc nhảy (đạt lên từ 2 bậc thì các cấp ở giữa tính là đã hoàn thành, BR-28). */
export const levelGap = (from: CefrLevel, to: CefrLevel) => ORDER.indexOf(to) - ORDER.indexOf(from);

/** Đang trong thời gian chờ thi lại (E3) theo giờ server. */
export function inCooldown(overview: Pick<LevelOverview, 'nextAttemptAt' | 'serverTime'>): boolean {
  if (!overview.nextAttemptAt) return false;
  return Date.parse(overview.nextAttemptAt) > Date.parse(overview.serverTime);
}

/** Được bắt đầu lượt mới không (hiển thị; server vẫn là nơi chặn). */
export function canStartLevelUp(overview: LevelOverview): boolean {
  return overview.inProgress === null && !inCooldown(overview);
}

/** Thứ tự hiển thị trong Select: cấp cao hơn trước (gần nhất lên đầu), rồi cấp thấp hơn. */
export function sortedOptions(overview: LevelOverview) {
  const idx = (l: CefrLevel) => ORDER.indexOf(l);
  const up = overview.options.filter((o) => o.direction === 'up').sort((a, b) => idx(a.cefrLevel) - idx(b.cefrLevel));
  const down = overview.options.filter((o) => o.direction === 'down').sort((a, b) => idx(b.cefrLevel) - idx(a.cefrLevel));
  return [...up, ...down];
}

/**
 * Cấp đang chọn sau mỗi lần tải tổng quan: giữ cấp cũ nếu server còn cho chọn; không còn (cấp vừa đổi ở nơi khác,
 * `INVALID_TARGET_LEVEL`) thì lấy cấp của lượt đang dở, rồi cấp đầu danh sách.
 */
export function pickTarget(prev: CefrLevel | null, overview: LevelOverview): CefrLevel | null {
  if (prev && overview.options.some((o) => o.cefrLevel === prev)) return prev;
  return overview.inProgress?.targetLevel ?? sortedOptions(overview)[0]?.cefrLevel ?? null;
}

/**
 * Cấp gửi khi bắt đầu bài lên cấp. Thường thì lượt dở (server hoặc trên máy) thắng, rồi cấp truyền vào, rồi cấp đang
 * chọn. Nút "Làm tiếp" của `LEVEL_UP_CONFLICT` (`resume`) mở đúng cấp server báo, kể cả khi lượt trên máy thuộc cấp khác.
 */
export function startGoal(p: { inProgressTarget: CefrLevel | null; explicit?: CefrLevel; target: CefrLevel | null; resume?: boolean }): CefrLevel | null {
  if (p.resume && p.explicit) return p.explicit;
  return p.inProgressTarget ?? p.explicit ?? p.target;
}

const code = (e: unknown) => (e as { code?: string } | null)?.code;
export const isCooldown = (e: unknown) => code(e) === COOLDOWN_ACTIVE;
export const isConflict = (e: unknown) => (e as { status?: number } | null)?.status === 409;

const asLevel = (v: unknown): CefrLevel | null => (typeof v === 'string' && (ORDER as readonly string[]).includes(v) ? (v as CefrLevel) : null);

/** `LEVEL_UP_CONFLICT`: lượt đang dở của cấp khác. `details` có thể null hoặc thiếu trường; trường sai kiểu coi như thiếu. */
export function levelUpConflictOf(e: unknown): { attemptId: string | null; targetLevel: CefrLevel | null } | null {
  if (code(e) !== LEVEL_UP_CONFLICT) return null;
  const d = (e as { details?: unknown }).details;
  const obj = d && typeof d === 'object' ? (d as Record<string, unknown>) : {};
  return { attemptId: typeof obj.attemptId === 'string' && obj.attemptId ? obj.attemptId : null, targetLevel: asLevel(obj.targetLevel) };
}

/** Lỗi khi bắt đầu bài lên cấp, để màn chọn câu và thao tác. */
export type StartError =
  | { kind: 'network' }
  | { kind: 'unknown' }
  /** Đang làm dở bài của cấp này: hiện "Làm tiếp". */
  | { kind: 'inProgress'; level: CefrLevel }
  /** Cấp đích chưa đủ nội dung. */
  | { kind: 'unavailable' }
  /** Cấp đã đổi (vd. ở thiết bị khác): tải lại tùy chọn. */
  | { kind: 'staleTarget' };

/** `LEVEL_UP_RETRY` và `LEVEL_UP_CONFLICT` không có cấp đều là lỗi chung kèm Thử lại. */
export function startErrorOf(e: unknown): StartError {
  if ((e as { status?: number } | null)?.status === 0) return { kind: 'network' };
  const conflict = levelUpConflictOf(e);
  if (conflict?.targetLevel) return { kind: 'inProgress', level: conflict.targetLevel };
  if (code(e) === LEVEL_UP_UNAVAILABLE) return { kind: 'unavailable' };
  if (code(e) === INVALID_TARGET_LEVEL) return { kind: 'staleTarget' };
  return { kind: 'unknown' };
}

export interface LevelUseCases {
  getOverview(): Promise<LevelOverview>;
  resume(userId: string): Promise<LevelUpProgress | null>;
  start(userId: string, target: CefrLevel): Promise<LevelUpProgress>;
  saveProgress(userId: string, p: LevelUpProgress): Promise<void>;
  /** Thành công hoặc 409 thì xoá tiến độ trên máy; lỗi khác giữ để thử lại. */
  submit(userId: string, p: LevelUpProgress): Promise<LevelUpResult>;
  moveDown(target: CefrLevel): Promise<LevelOverview>;
  isExpired(p: LevelUpProgress, deviceNow: number): boolean;
}

/**
 * `onLevelChanged`: gọi sau khi cấp đổi thật (đạt bài thi hoặc xuống cấp), để bỏ ảnh chụp Home/Roadmap của cấp cũ;
 * lỗi ở bước này không làm hỏng kết quả.
 */
export function createLevelUseCases(
  repo: LevelRepository,
  store: LevelProgressStore,
  now: () => number,
  onLevelChanged: () => Promise<void> = async () => undefined,
): LevelUseCases {
  const changed = () => onLevelChanged().catch(() => undefined);
  const resume = async (userId: string) => {
    try {
      return parseLevelUpProgress(await store.load(userId));
    } catch {
      return null;
    }
  };
  return {
    getOverview: () => repo.getOverview(),
    resume,
    async start(userId, target) {
      const begin = async (goal: CefrLevel) => {
        const test = await repo.startLevelUpTest(goal);
        const p = mergeWithServer(await resume(userId), test, clockOffsetMs(test.serverTime, now()));
        await store.save(userId, p).catch(() => undefined);
        return p;
      };
      try {
        return await begin(target);
      } catch (e) {
        // Đang dở lượt của cấp khác và server cho biết đủ lượt đó: mở thẳng lượt ấy. Backend trả lại lượt đang dở khi
        // gọi lại với đúng cấp của nó (LevelChangeService.startLevelUp → resumed).
        const conflict = levelUpConflictOf(e);
        if (conflict?.attemptId && conflict.targetLevel && conflict.targetLevel !== target) return begin(conflict.targetLevel);
        throw e;
      }
    },
    saveProgress: (userId, p) => store.save(userId, p).catch(() => undefined),
    async submit(userId, p) {
      try {
        const r = await repo.submitLevelUpTest(p.test.attemptId, toSubmitAnswers(p));
        await store.clear().catch(() => undefined);
        if (r.passed) await changed();
        return r;
      } catch (e) {
        if (isConflict(e)) await store.clear().catch(() => undefined);
        throw e;
      }
    },
    async moveDown(target) {
      const r = await repo.moveDown(target);
      await changed();
      return r;
    },
    isExpired: (p, deviceNow) => remainingMs(p.test.deadline, p.offsetMs, deviceNow) <= 0,
  };
}
