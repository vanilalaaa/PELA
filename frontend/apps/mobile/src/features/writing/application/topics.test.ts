import { describe, expect, it } from 'vitest';
import { topicProgress, visibleWritingTopics } from './topics';
import type { WritingTopic } from './types';

const topic = (name: string, promptCount: number, doneCount = 0, preferred = false): WritingTopic => ({ name, promptCount, doneCount, preferred });

describe('visibleWritingTopics', () => {
  it('giữ thứ tự server (hợp sở thích trước), bỏ chủ đề không có đề', () => {
    const list = [topic('Travel', 6, 1, true), topic('Empty', 0), topic('Work', 3)];
    expect(visibleWritingTopics(list).map((t) => t.name)).toEqual(['Travel', 'Work']);
  });

  it('danh sách rỗng hoặc mọi chủ đề không có đề thì rỗng', () => {
    expect(visibleWritingTopics([])).toEqual([]);
    expect(visibleWritingTopics([topic('A', 0)])).toEqual([]);
  });
});

describe('topicProgress', () => {
  it('đã làm / tổng số đề, chặn trong [0, tổng]', () => {
    expect(topicProgress(topic('A', 6, 2))).toEqual({ done: 2, total: 6 });
    expect(topicProgress(topic('A', 6, 9))).toEqual({ done: 6, total: 6 });
    expect(topicProgress(topic('A', 6, -1))).toEqual({ done: 0, total: 6 });
  });
});
