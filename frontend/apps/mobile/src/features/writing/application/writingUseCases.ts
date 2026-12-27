import type { WritingRepository } from './WritingRepository';
import { normalizeTitle } from './display';
import { isSettled } from './feedback';
import type { WritingPromptChoice, WritingQuotaSnapshot, WritingSubmission, WritingSubmitInput } from './types';

export interface WaitForGradingOptions {
  /** Khoảng giữa hai lần hỏi server (ms). */
  intervalMs: number;
  /** Hết thời gian chờ thì trả bản mới nhất (vẫn `pending`); người học có thể rời màn (UC-10 bước 4). */
  timeoutMs: number;
  sleep: (ms: number) => Promise<void>;
  /** Màn đã rời: dừng hỏi, trả bản mới nhất. */
  isCancelled?: () => boolean;
  /** Mỗi lần nhận bản mới (để màn cập nhật trạng thái). */
  onUpdate?: (submission: WritingSubmission) => void;
}

export interface WritingUseCases extends WritingRepository {
  /** Lượt chấm còn lại; lỗi thì null (phần phụ của Hub: không làm hỏng danh sách đề, `nextQuota` giữ số cũ). */
  readQuota(): Promise<WritingQuotaSnapshot | null>;
  /** Dựng body nộp bài từ đề đã chọn: gửi đúng promptSource + ragCacheId/promptQuestionId (OpenAPI). */
  submitForPrompt(
    submissionId: string,
    prompt: WritingPromptChoice | null,
    text: string,
    title?: string | null,
  ): ReturnType<WritingRepository['submit']>;
  /**
   * Hỏi `GET /practice/writing/submissions/{id}` đến khi chấm xong (`graded`), hẹn chấm lại (`retry_queued`, GAP-10),
   * chấm hỏng (`failed`), hết thời gian chờ hoặc màn bị rời. Không tự tính điểm hay sao (BR-23).
   */
  waitForGrading(submissionId: string, options: WaitForGradingOptions): Promise<WritingSubmission>;
}

/** Body nộp bài theo nguồn đề; `null` = viết tự do (freeform), kèm tiêu đề nếu có (API-56). */
export function buildSubmitInput(
  submissionId: string,
  prompt: WritingPromptChoice | null,
  text: string,
  title: string | null = null,
): WritingSubmitInput {
  if (!prompt) {
    const t = normalizeTitle(title);
    return t ? { submissionId, promptSource: 'freeform', text, title: t } : { submissionId, promptSource: 'freeform', text };
  }
  if (prompt.promptSource === 'ai_generated') {
    return { submissionId, promptSource: 'ai_generated', ragCacheId: prompt.ragCacheId ?? null, text };
  }
  return { submissionId, promptSource: 'bank', promptQuestionId: prompt.questionId ?? null, text };
}

export function createWritingUseCases(repo: WritingRepository): WritingUseCases {
  return {
    listTopics: () => repo.listTopics(),
    listPrompts: (topic, limit) => repo.listPrompts(topic, limit),
    getQuota: () => repo.getQuota(),
    readQuota: () => repo.getQuota().catch(() => null),
    generatePrompt: (input) => repo.generatePrompt(input),
    submit: (input) => repo.submit(input),
    getSubmission: (id) => repo.getSubmission(id),
    getHistory: (query) => repo.getHistory(query),
    addVocabSuggestion: (id) => repo.addVocabSuggestion(id),
    dismissVocabSuggestion: (id) => repo.dismissVocabSuggestion(id),
    submitForPrompt: (submissionId, prompt, text, title) => repo.submit(buildSubmitInput(submissionId, prompt, text, title)),
    async waitForGrading(submissionId, { intervalMs, timeoutMs, sleep, isCancelled, onUpdate }) {
      let waited = 0;
      for (;;) {
        const submission = await repo.getSubmission(submissionId);
        onUpdate?.(submission);
        if (isSettled(submission.status) || waited >= timeoutMs || isCancelled?.()) return submission;
        await sleep(intervalMs);
        waited += intervalMs;
        if (isCancelled?.()) return submission;
      }
    },
  };
}
