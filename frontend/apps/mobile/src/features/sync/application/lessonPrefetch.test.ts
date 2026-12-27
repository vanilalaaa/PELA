import { describe, expect, it } from 'vitest';
import { prefetchLessons, selectLessonsToPrefetch, type LocalRoadmap } from './lessonPrefetch';

const roadmap: LocalRoadmap = {
  topics: [
    { topicId: 't3', orderIndex: 3, status: 'locked' },
    { topicId: 't1', orderIndex: 1, status: 'completed' },
    { topicId: 't2', orderIndex: 2, status: 'in_progress' },
    { topicId: 't4', orderIndex: 4, status: 'locked' },
  ],
  lessons: [
    { lessonId: 'l1a', topicId: 't1', orderIndex: 1, completed: false },
    { lessonId: 'l2b', topicId: 't2', orderIndex: 2, completed: false },
    { lessonId: 'l2a', topicId: 't2', orderIndex: 1, completed: true },
    { lessonId: 'l2c', topicId: 't2', orderIndex: 3, completed: false },
    { lessonId: 'l3a', topicId: 't3', orderIndex: 1, completed: false },
    { lessonId: 'l4a', topicId: 't4', orderIndex: 1, completed: false },
  ],
};

describe('selectLessonsToPrefetch', () => {
  it('bài chưa xong của Topic đang học rồi Topic kế, theo thứ tự; bỏ Topic đã qua và sau nữa', () => {
    expect(selectLessonsToPrefetch(roadmap)).toEqual(['l2b', 'l2c', 'l3a']);
  });
  it('Topic chưa có tiến độ (null) coi là đang học; giới hạn số bài', () => {
    const r: LocalRoadmap = { topics: [{ topicId: 't2', orderIndex: 2, status: null }, { topicId: 't3', orderIndex: 3, status: null }], lessons: roadmap.lessons };
    expect(selectLessonsToPrefetch(r, 2)).toEqual(['l2b', 'l2c']);
  });
  it('mọi Topic đã xong hoặc khóa, hoặc chưa kéo gì: không tải', () => {
    expect(selectLessonsToPrefetch({ topics: [{ topicId: 't1', orderIndex: 1, status: 'completed' }], lessons: roadmap.lessons })).toEqual([]);
    expect(selectLessonsToPrefetch({ topics: [], lessons: [] })).toEqual([]);
  });
});

describe('prefetchLessons', () => {
  it('bỏ bài đã có, tải tuần tự, đếm bài tải được; bài lỗi không ném', async () => {
    const calls: string[] = [];
    const n = await prefetchLessons(
      {
        readRoadmap: async () => roadmap,
        hasContent: async (_u, id) => id === 'l2b',
        prefetch: async (_u, id) => (calls.push(id), id === 'l3a' ? null : { id }),
      },
      'u1',
    );
    expect(calls).toEqual(['l2c', 'l3a']);
    expect(n).toBe(1);
  });
  it('giới hạn số yêu cầu mỗi lần, kể cả yêu cầu lỗi', async () => {
    const calls: string[] = [];
    await prefetchLessons({ readRoadmap: async () => roadmap, hasContent: async () => false, prefetch: async (_u, id) => (calls.push(id), null) }, 'u1', 2);
    expect(calls).toEqual(['l2b', 'l2c']);
  });
  it('lỗi đọc trạng thái bài trên máy: coi như chưa có', async () => {
    const calls: string[] = [];
    await prefetchLessons({ readRoadmap: async () => roadmap, hasContent: async () => Promise.reject(new Error('x')), prefetch: async (_u, id) => (calls.push(id), {}) }, 'u1');
    expect(calls).toEqual(['l2b', 'l2c', 'l3a']);
  });
});

describe('prefetchLessons: đổi tài khoản', () => {
  it('người khác đăng nhập giữa chừng: dừng tải', async () => {
    let current = 'u';
    const fetched: string[] = [];
    const n = await prefetchLessons(
      {
        readRoadmap: async () => roadmap,
        hasContent: async () => false,
        prefetch: async (_u, id) => {
          fetched.push(id);
          current = 'v';
          return {};
        },
        isCurrentUser: (u) => u === current,
      },
      'u',
    );
    expect(fetched).toEqual(['l2b']);
    expect(n).toBe(1);
  });
});
