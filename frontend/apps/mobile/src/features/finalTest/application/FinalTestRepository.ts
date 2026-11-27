import type { FinalTestPaper, FinalTestResult, FinalTestStatus, FinalTestSubmitInput } from './types';

export interface FinalTestRepository {
  getStatus(topicId: string): Promise<FinalTestStatus>;
  /** Server cấp `attemptId`; đang có lượt dở thì trả lại đúng lượt đó. Hết lượt/khoá → 423. */
  start(topicId: string): Promise<FinalTestPaper>;
  /** Gửi lại cùng `attemptId` là idempotent; lượt đã chấm khác → 409. */
  submit(input: FinalTestSubmitInput): Promise<FinalTestResult>;
}
