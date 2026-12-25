import type { FinalTestRepository } from './FinalTestRepository';
import type { FinalTestProgressStore } from './FinalTestProgressStore';
import { mergeWithServer, parseFinalTestProgress, toSubmitAnswers, type FinalTestProgress } from './finalTestProgress';
import { FINAL_TEST_CONFLICT, type FinalTestQuestion, type FinalTestResult, type FinalTestStatus } from './types';

/** Số lượt còn lại (hiển thị); quyết định khoá/mở vẫn do server (BR-20). */
export function attemptsLeft(status: FinalTestStatus): number {
  return status.locked ? 0 : Math.max(0, status.attemptsAllowed - status.attemptsUsed);
}

/** Khóa do trượt hết lượt (BR-20): chỉ khi đó có tiến độ sao mở khóa; lý do khác chỉ báo đang khóa. */
export const FINAL_TEST_FAILED_LOCK = 'final_test_failed';
export const isFailedLock = (status: Pick<FinalTestStatus, 'lockReason'>): boolean => status.lockReason === FINAL_TEST_FAILED_LOCK;

/** Chưa học xong các bài của Topic: Final Test chưa mở (không phải khóa). */
export const LESSONS_INCOMPLETE_LOCK = 'lessons_incomplete';
export const isNotOpen = (status: Pick<FinalTestStatus, 'lockReason'>): boolean => status.lockReason === LESSONS_INCOMPLETE_LOCK;

/** Câu nghe mà server không gửi audioUrl (API-63): vẫn hiện và chấm, chỉ không phát được. */
export const audioMissing = (q: Pick<FinalTestQuestion, 'type' | 'audioUrl'>): boolean => q.type === 'listen_choose' && !q.audioUrl;

export type FinalTestOutcome = 'passed' | 'retry' | 'locked';

/** Màn kết quả: đạt (26) · trượt còn lượt (26b) · trượt hết lượt, khoá (26c). */
export function outcome(result: Pick<FinalTestResult, 'passed' | 'status'>): FinalTestOutcome {
  if (result.passed) return 'passed';
  return result.status.locked || attemptsLeft(result.status) === 0 ? 'locked' : 'retry';
}

/** Số câu còn thiếu để đạt ngưỡng (ngưỡng từ server). */
export function missingToPass(correct: number, total: number, passPercent: number): number {
  const need = Math.ceil((passPercent / 100) * total - 1e-9);
  return Math.max(need - correct, 0);
}

/** Lỗi khi bắt đầu Final Test (openapi: 409 FINAL_TEST_PASSED, LESSONS_INCOMPLETE, TOPIC_LOCKED; 423 FINAL_TEST_LOCKED; 503 FINAL_TEST_UNAVAILABLE). */
export type FinalTestStartError = 'network' | 'passed' | 'lessonsIncomplete' | 'locked' | 'unavailable' | 'unknown';

export function finalTestStartError(e: unknown): FinalTestStartError {
  const err = e as { status?: number; code?: string } | null;
  if (err?.status === 0) return 'network';
  switch (err?.code) {
    case 'FINAL_TEST_PASSED':
      return 'passed';
    case 'LESSONS_INCOMPLETE':
      return 'lessonsIncomplete';
    case 'TOPIC_LOCKED':
    case 'FINAL_TEST_LOCKED':
      return 'locked';
    case 'FINAL_TEST_UNAVAILABLE':
      return 'unavailable';
    default:
      return 'unknown';
  }
}

/**
 * Lỗi khi tải trạng thái Final Test (gồm `GET …/final-test/{attemptId}/result` của lượt trượt gần nhất): 409 ATTEMPT_IN_PROGRESS
 * (lượt chưa nộp, còn hạn) có câu riêng. App chỉ lấy kết quả của lượt đã trượt nên mã này chỉ gặp khi dữ liệu lệch.
 */
export type FinalTestLoadError = 'network' | 'unknown' | 'attemptInProgress';

export function finalTestLoadError(e: unknown): FinalTestLoadError {
  const err = e as { status?: number; code?: string } | null;
  if (err?.status === 0) return 'network';
  return err?.code === 'ATTEMPT_IN_PROGRESS' ? 'attemptInProgress' : 'unknown';
}

export const isConflict = (e: unknown) =>
  typeof e === 'object' && e !== null && ((e as { status?: number }).status === 409 || (e as { code?: string }).code === FINAL_TEST_CONFLICT);

export interface FinalTestUseCases {
  getStatus(topicId: string): Promise<FinalTestStatus>;
  resume(userId: string, topicId: string): Promise<FinalTestProgress | null>;
  /** Cần mạng. Server trả lượt dở nếu có; gộp với đáp án đã lưu trên máy. */
  start(userId: string, topicId: string): Promise<FinalTestProgress>;
  saveProgress(userId: string, progress: FinalTestProgress): Promise<void>;
  /** Thành công hoặc 409 thì xoá tiến độ trên máy; lỗi khác giữ để thử lại. */
  submit(userId: string, progress: FinalTestProgress): Promise<FinalTestResult>;
  attemptsLeft: typeof attemptsLeft;
}

export function createFinalTestUseCases(repo: FinalTestRepository, store: FinalTestProgressStore): FinalTestUseCases {
  const resume = async (userId: string, topicId: string) => {
    try {
      return parseFinalTestProgress(await store.load(userId, topicId), topicId);
    } catch {
      return null;
    }
  };
  return {
    getStatus: (id) => repo.getStatus(id),
    resume,
    async start(userId, topicId) {
      const paper = await repo.start(topicId);
      const progress = mergeWithServer(await resume(userId, topicId), paper);
      await store.save(userId, topicId, progress).catch(() => undefined);
      return progress;
    },
    saveProgress: (userId, p) => store.save(userId, p.paper.topicId, p).catch(() => undefined),
    async submit(userId, p) {
      try {
        const result = await repo.submit({ attemptId: p.paper.attemptId, topicId: p.paper.topicId, answers: toSubmitAnswers(p) });
        await store.clear(userId, p.paper.topicId).catch(() => undefined);
        return result;
      } catch (e) {
        if (isConflict(e)) await store.clear(userId, p.paper.topicId).catch(() => undefined);
        throw e;
      }
    },
    attemptsLeft,
  };
}
