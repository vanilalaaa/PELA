import { describe, expect, it } from 'vitest';
import roadmapFixture from '@pela/fixtures/mock/roadmap.json';
import { defaultExpandedTopic, parseRoadmap, topicView, unlockProgress } from './roadmapUseCases';
import type { Roadmap, RoadmapTopic } from './types';

const road = roadmapFixture as Roadmap;
const topic = (i: number) => road.topics[i]!;

describe('roadmap.topicView', () => {
  it('Topic xong: mọi bài done, Final Test passed', () => {
    const v = topicView(topic(0));
    expect(v.lessons.every((l) => l.state === 'done')).toBe(true);
    expect(v).toMatchObject({ doneCount: 5, lessonCount: 5, finalTest: { state: 'passed' }, unlock: null });
  });

  it('Topic đang học: bài chưa học đầu tiên là current, bài server khoá là locked, Final Test khoá', () => {
    const v = topicView(topic(1));
    expect(v.lessons.map((l) => l.state)).toEqual(['done', 'done', 'current', 'locked', 'locked']);
    expect(v.lessons[2]).toMatchObject({ resume: false, minutes: 7 });
    expect(v.finalTest).toMatchObject({ state: 'locked', questionCount: 20, attemptsLeft: 3, attemptsAllowed: 3 });
  });

  it('bài đang dở được ưu tiên làm current và có nhãn học tiếp', () => {
    const t: RoadmapTopic = { ...topic(1), lessons: topic(1).lessons.map((l, i) => (i === 3 ? { ...l, status: 'in_progress' } : l)) };
    const v = topicView(t);
    expect(v.lessons[3]).toMatchObject({ state: 'current', resume: true });
    expect(v.lessons[2]!.state).toBe('open');
  });

  it('Topic khoá do Topic trước: mọi node khoá', () => {
    const v = topicView(topic(2));
    expect(v.lessons.every((l) => l.state === 'locked')).toBe(true);
    expect(v.finalTest.state).toBe('locked');
    expect(v.unlock).toBeNull();
  });

  it('BR-20: trượt lượt 3 → Lesson vẫn học lại được, Final Test khoá, x/y sao từ server', () => {
    const t: RoadmapTopic = {
      ...topic(1),
      status: 'locked',
      lockReason: 'final_test_failed',
      lessons: topic(1).lessons.map((l) => ({ ...l, status: 'completed' as const })),
      finalTest: { ...topic(1).finalTest, attemptsUsed: 3, starsEarnedSinceLock: 18, starsRequiredToUnlock: 25 },
    };
    const v = topicView(t);
    expect(v.lessons.every((l) => l.state === 'done')).toBe(true);
    expect(v.finalTest).toMatchObject({ state: 'locked', attemptsLeft: 0 });
    expect(v.unlock).toEqual({ earned: 18, required: 25, progress: 0.72 });
  });

  it('Final Test available khi server mở', () => {
    const t: RoadmapTopic = { ...topic(1), finalTest: { ...topic(1).finalTest, status: 'available', attemptsUsed: 1 } };
    expect(topicView(t).finalTest).toMatchObject({ state: 'available', attemptsLeft: 2 });
  });
});

describe('roadmap.unlockProgress', () => {
  it('chặn 0–1, ngưỡng 0 → 0', () => {
    const t: RoadmapTopic = { ...topic(1), lockReason: 'final_test_failed', finalTest: { ...topic(1).finalTest, starsEarnedSinceLock: 40, starsRequiredToUnlock: 30 } };
    expect(unlockProgress(t)?.progress).toBe(1);
    expect(unlockProgress({ ...t, finalTest: { ...t.finalTest, starsRequiredToUnlock: 0 } })?.progress).toBe(0);
  });
});

describe('roadmap.defaultExpandedTopic', () => {
  it('Topic đang học → Topic chưa xong → Topic khoá do Final Test → Topic đầu', () => {
    expect(defaultExpandedTopic(road)).toBe(topic(1).topicId);
    const noProgress: Roadmap = { ...road, topics: road.topics.map((t) => (t.status === 'in_progress' ? { ...t, status: 'available' as const } : t)) };
    expect(defaultExpandedTopic(noProgress)).toBe(topic(1).topicId);
    const failed: Roadmap = { ...road, topics: road.topics.map((t, i) => (i === 1 ? { ...t, status: 'locked' as const, lockReason: 'final_test_failed' as const } : t)) };
    expect(defaultExpandedTopic(failed)).toBe(topic(1).topicId);
    expect(defaultExpandedTopic({ ...road, topics: [] })).toBeNull();
  });
});

describe('roadmap.parseRoadmap', () => {
  it('nhận fixture; khuôn cũ (thiếu finalTest) → null', () => {
    expect(parseRoadmap(road)).toEqual(road);
    expect(parseRoadmap({ cefrLevel: 'A2', topics: [{ lessons: [] }] })).toBeNull();
    expect(parseRoadmap('x')).toBeNull();
  });
});
