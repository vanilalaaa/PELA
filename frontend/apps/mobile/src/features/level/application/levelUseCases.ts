import type { CefrLevel } from '../../../domain/types';
import { clockOffsetMs, remainingMs } from '../../../core/application/countdown';
import type { LevelProgressStore, LevelRepository } from './LevelRepository';
import { mergeWithServer, parseLevelUpProgress, toSubmitAnswers, type LevelUpProgress } from './levelUpProgress';
import { COOLDOWN_ACTIVE, type LevelOverview, type LevelUpResult } from './types';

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

const code = (e: unknown) => (e as { code?: string } | null)?.code;
export const isCooldown = (e: unknown) => code(e) === COOLDOWN_ACTIVE;
export const isConflict = (e: unknown) => (e as { status?: number } | null)?.status === 409;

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
      const test = await repo.startLevelUpTest(target);
      const p = mergeWithServer(await resume(userId), test, clockOffsetMs(test.serverTime, now()));
      await store.save(userId, p).catch(() => undefined);
      return p;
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
