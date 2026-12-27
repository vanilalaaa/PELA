import type { PlacementRepository } from './PlacementRepository';
import type { PlacementProgressStore } from './PlacementProgressStore';
import { newProgress, parsePlacementProgress, toSubmitAnswers, type PlacementProgress } from './placementProgress';
import { clockOffsetMs, remainingMs } from '../../../core/application/countdown';
import { PLACEMENT_ALREADY_TAKEN, type PlacementResult } from './types';

/** Lỗi 409 khi đã làm bài (BR-19): caller lấy lại trạng thái từ server rồi vào app. */
export function isAlreadyTaken(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === PLACEMENT_ALREADY_TAKEN;
}

/**
 * Lỗi khi bắt đầu bài kiểm tra xếp lớp (`POST /placement-test/start`, `/start-from-beginning`):
 * 409 SURVEY_REQUIRED → về khảo sát; 409 PLACEMENT_NOT_REQUIRED → đã có bậc, vào học; 503 PLACEMENT_UNAVAILABLE → chưa đủ câu hỏi.
 * Mã khác và mã lạ dùng câu chung.
 */
export type PlacementStartError = 'network' | 'unknown' | 'surveyRequired' | 'notRequired' | 'unavailable';

export function placementStartError(error: unknown): PlacementStartError {
  const e = error as { status?: unknown; code?: unknown } | null;
  if (e?.status === 0) return 'network';
  if (e?.code === 'SURVEY_REQUIRED') return 'surveyRequired';
  if (e?.code === 'PLACEMENT_NOT_REQUIRED') return 'notRequired';
  if (e?.code === 'PLACEMENT_UNAVAILABLE') return 'unavailable';
  return 'unknown';
}

/** Nút kèm lỗi: SURVEY_REQUIRED → "Làm khảo sát", PLACEMENT_NOT_REQUIRED → "Vào học"; lỗi khác không có nút. */
export const placementFollowUp = (error: PlacementStartError | null): 'survey' | 'home' | null =>
  error === 'surveyRequired' ? 'survey' : error === 'notRequired' ? 'home' : null;

export interface PlacementUseCases {
  /** Lượt dở trên máy của tài khoản (null nếu không có / hỏng). */
  resume(userId: string): Promise<PlacementProgress | null>;
  /** Tạo lượt mới và lưu ngay. */
  start(userId: string): Promise<PlacementProgress>;
  saveProgress(userId: string, progress: PlacementProgress): Promise<void>;
  /** Nộp; thành công hoặc 409 thì xoá tiến độ trên máy. Lỗi khác giữ để thử lại. */
  submit(progress: PlacementProgress): Promise<PlacementResult>;
  /** Hết giờ theo giờ server ước tính. */
  isExpired(progress: PlacementProgress, deviceNow: number): boolean;
}

export function createPlacementUseCases(
  repo: PlacementRepository,
  store: PlacementProgressStore,
  now: () => number,
): PlacementUseCases {
  return {
    async resume(userId) {
      try {
        return parsePlacementProgress(await store.load(userId));
      } catch {
        return null;
      }
    },
    async start(userId) {
      try {
        const attempt = await repo.start();
        const progress = newProgress(attempt, clockOffsetMs(attempt.serverTime, now()));
        await store.save(userId, progress).catch(() => undefined);
        return progress;
      } catch (error) {
        if (isAlreadyTaken(error)) await store.clear().catch(() => undefined);
        throw error;
      }
    },
    saveProgress: (userId, progress) => store.save(userId, progress).catch(() => undefined),
    async submit(progress) {
      try {
        const result = await repo.submit(progress.attempt.attemptId, toSubmitAnswers(progress));
        await store.clear().catch(() => undefined);
        return result;
      } catch (error) {
        if (isAlreadyTaken(error)) await store.clear().catch(() => undefined);
        throw error;
      }
    },
    isExpired: (p, deviceNow) => remainingMs(p.attempt.deadline, p.offsetMs, deviceNow) <= 0,
  };
}
