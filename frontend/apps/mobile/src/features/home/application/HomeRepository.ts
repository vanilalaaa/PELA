import type { HomeSummary } from './types';

export interface HomeRepository {
  /** Tổng quan Home của learner (server chọn theo JWT), API-23. */
  getSummary(): Promise<HomeSummary>;
}
