import type { WritingTopic } from './types';

/** Chủ đề hiện ở màn chọn đề: giữ thứ tự server trả, bỏ chủ đề không có đề nào (không có gì để chọn). */
export const visibleWritingTopics = (topics: readonly WritingTopic[]): WritingTopic[] => topics.filter((t) => t.promptCount > 0);

/** Số đề đã làm không vượt số đề (dữ liệu lệch thì không hiện "7/6"). */
export const topicProgress = (t: WritingTopic): { done: number; total: number } => ({
  done: Math.min(Math.max(t.doneCount, 0), t.promptCount),
  total: t.promptCount,
});
