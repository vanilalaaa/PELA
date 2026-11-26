import type { SnapshotStore } from '../../../core/application/snapshot';
import type { RoadmapRepository } from './RoadmapRepository';
import type { LessonSummary, Roadmap, RoadmapTopic, TopicLockReason } from './types';

const byOrder = <T extends { orderIndex: number }>(items: readonly T[]) => [...items].sort((a, b) => a.orderIndex - b.orderIndex);

/** Bài học kế tiếp nên học: bài đang dở trước, rồi bài chưa học đầu tiên của chủ đề chưa khoá. */
export function nextLesson(roadmap: Roadmap): LessonSummary | null {
  const open = roadmap.topics.filter((t) => t.status !== 'locked');
  for (const status of ['in_progress', 'not_started'] as const) {
    for (const topic of open) {
      const lesson = byOrder(topic.lessons).find((l) => l.status === status);
      if (lesson) return lesson;
    }
  }
  return null;
}

/** done = đã xong (học lại được) · current = bài nên học bây giờ · open = mở, chưa học · locked = chưa mở. */
export type LessonNodeState = 'done' | 'current' | 'open' | 'locked';

/** Vòng tiến độ quanh node: rỗng (chưa học), một phần (đang dở), đầy (xong), khoá. */
export type NodeRing =
  | { kind: 'empty' }
  | { kind: 'partial'; passed: number; total: number; fraction: number }
  | { kind: 'full' }
  | { kind: 'locked' };

export interface LessonNode {
  lessonId: string;
  order: number;
  title: string;
  newWords: number;
  state: LessonNodeState;
  /** Bài đang học dở (nhãn "Học tiếp" thay cho "Học"). */
  resume: boolean;
  ring: NodeRing;
  /** Sao tốt nhất (hiện dưới node đã xong). */
  stars: number;
}

export type LocalProgress = Record<string, { passed: number; total: number }>;

/**
 * Vòng tiến độ của một bài. Tiến độ trên máy (phiên dở, LessonProgressStore) mới hơn số server nên được ưu tiên
 * khi có. Phần trăm = câu đã qua ÷ tổng câu, chặn 0–1.
 */
export function nodeRing(state: LessonNodeState, server: { passed: number; total: number } | null, local?: { passed: number; total: number }): NodeRing {
  if (state === 'locked') return { kind: 'locked' };
  if (state === 'done') return { kind: 'full' };
  const p = local ?? server;
  if (!p || p.total <= 0 || p.passed <= 0) return { kind: 'empty' };
  const passed = Math.min(p.passed, p.total);
  return { kind: 'partial', passed, total: p.total, fraction: passed / p.total };
}

export interface FinalTestNode {
  state: 'locked' | 'available' | 'passed';
  questionCount: number;
  attemptsLeft: number;
  attemptsAllowed: number;
}

export interface UnlockProgress {
  earned: number;
  required: number;
  /** 0–1 cho thanh tiến độ. */
  progress: number;
}

export interface TopicView {
  topicId: string;
  order: number;
  name: string;
  status: RoadmapTopic['status'];
  lockReason: TopicLockReason | null;
  doneCount: number;
  lessonCount: number;
  lessons: LessonNode[];
  finalTest: FinalTestNode;
  /** Chỉ có khi Final Test bị khoá do trượt lượt 3 (BR-20, FLOW-1): số liệu từ server. */
  unlock: UnlockProgress | null;
}

/** Sao còn thiếu để mở Final Test; ngưỡng do server trả (AS-5), không hard-code. */
export function unlockProgress(topic: RoadmapTopic): UnlockProgress | null {
  if (topic.lockReason !== 'final_test_failed') return null;
  const { starsEarnedSinceLock: earned, starsRequiredToUnlock: required } = topic.finalTest;
  return { earned, required, progress: required > 0 ? Math.min(Math.max(earned / required, 0), 1) : 0 };
}

/** Hiển thị một Topic trên Roadmap. Chỉ đọc trạng thái server trả; không tự mở khoá bài (BR-23). */
export function topicView(topic: RoadmapTopic, local: LocalProgress = {}): TopicView {
  const lessons = byOrder(topic.lessons);
  const topicBlocked = topic.lockReason === 'previous_topic';
  const current =
    lessons.find((l) => l.status === 'in_progress' || (l.status === 'not_started' && local[l.lessonId])) ??
    lessons.find((l) => l.status === 'not_started') ??
    null;
  const nodes: LessonNode[] = lessons.map((l) => {
    let state: LessonNodeState;
    if (topicBlocked || l.status === 'locked') state = 'locked';
    else if (l.status === 'completed') state = 'done';
    else if (current && l.lessonId === current.lessonId) state = 'current';
    else state = 'open';
    const localP = local[l.lessonId];
    return {
      lessonId: l.lessonId,
      order: l.orderIndex,
      title: l.title,
      newWords: l.newWordCount,
      state,
      resume: l.status === 'in_progress' || localP !== undefined,
      ring: nodeRing(state, l.progress, localP),
      stars: l.starsEarned,
    };
  });
  const ft = topic.finalTest;
  const finalState: FinalTestNode['state'] =
    ft.status === 'passed' ? 'passed' : topicBlocked || topic.lockReason === 'final_test_failed' ? 'locked' : ft.status;
  return {
    topicId: topic.topicId,
    order: topic.orderIndex,
    name: topic.name,
    status: topic.status,
    lockReason: topic.lockReason,
    doneCount: lessons.filter((l) => l.status === 'completed').length,
    lessonCount: lessons.length,
    lessons: nodes,
    finalTest: {
      state: finalState,
      questionCount: ft.questionCount,
      attemptsLeft: finalState === 'locked' && topic.lockReason === 'final_test_failed' ? 0 : Math.max(ft.attemptsAllowed - ft.attemptsUsed, 0),
      attemptsAllowed: ft.attemptsAllowed,
    },
    unlock: unlockProgress(topic),
  };
}

/** Topic mở sẵn: đang học, không thì Topic đầu tiên chưa xong và chưa khoá, không thì Topic đầu. */
export function defaultExpandedTopic(roadmap: Roadmap): string | null {
  const topics = byOrder(roadmap.topics);
  return (
    topics.find((t) => t.status === 'in_progress')?.topicId ??
    topics.find((t) => t.status === 'available')?.topicId ??
    topics.find((t) => t.status === 'locked' && t.lockReason === 'final_test_failed')?.topicId ??
    topics[0]?.topicId ??
    null
  );
}

/** Topic theo thứ tự hiển thị. */
export function orderedTopics(roadmap: Roadmap): RoadmapTopic[] {
  return byOrder(roadmap.topics);
}

/** Dạng lưu ảnh chụp; dữ liệu hỏng hoặc khuôn cũ → null. */
export function parseRoadmap(raw: unknown): Roadmap | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Roadmap>;
  if (typeof r.cefrLevel !== 'string' || !Array.isArray(r.topics)) return null;
  if (!r.topics.every((t) => t && Array.isArray(t.lessons) && typeof t.finalTest === 'object' && t.finalTest !== null)) return null;
  return r as Roadmap;
}

export interface RoadmapUseCases extends RoadmapRepository {
  nextLesson: typeof nextLesson;
  snapshots: SnapshotStore<Roadmap>;
}

export function createRoadmapUseCases(repo: RoadmapRepository, snapshots: SnapshotStore<Roadmap>): RoadmapUseCases {
  return { getRoadmap: () => repo.getRoadmap(), nextLesson, snapshots };
}
