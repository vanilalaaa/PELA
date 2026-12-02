/** Lượt Final Test đang làm trên máy, theo tài khoản và Topic. Nộp xong (hoặc 409) thì xoá. */
export interface FinalTestProgressStore {
  load(userId: string, topicId: string): Promise<unknown>;
  save(userId: string, topicId: string, progress: unknown): Promise<void>;
  clear(userId: string, topicId: string): Promise<void>;
}
