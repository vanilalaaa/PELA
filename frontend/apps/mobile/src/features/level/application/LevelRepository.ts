import type { CefrLevel } from '../../../domain/types';
import type { LevelOverview, LevelUpAnswer, LevelUpResult, LevelUpTest } from './types';

export interface LevelRepository {
  getOverview(): Promise<LevelOverview>;
  /** Server cấp `attemptId`; có lượt dở thì trả lại. Trong thời gian chờ → 409 COOLDOWN_ACTIVE. */
  startLevelUpTest(targetLevel: CefrLevel): Promise<LevelUpTest>;
  /** Gửi lại cùng attempt là idempotent; lượt đã chấm khác → 409. */
  submitLevelUpTest(attemptId: string, answers: LevelUpAnswer[]): Promise<LevelUpResult>;
  /** Xuống cấp, không cần thi (BR-28). Trả tổng quan mới. */
  moveDown(targetLevel: CefrLevel): Promise<LevelOverview>;
}

export interface LevelProgressStore {
  load(userId: string): Promise<unknown>;
  save(userId: string, progress: unknown): Promise<void>;
  clear(): Promise<void>;
}
