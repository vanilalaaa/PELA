import type { CefrLevel } from '../../../domain/types';

/** UC-06 lộ trình (SRS 4.1.5 Topic, 4.1.6 Lesson, 4.1.8 Lesson progress, 4.1.10 Topic progress). */
export type TopicStatus = 'available' | 'in_progress' | 'completed' | 'locked';
/** `locked`: server chưa mở bài (học tuần tự trong Topic). */
export type LessonStatus = 'not_started' | 'in_progress' | 'completed' | 'locked';
/**
 * Lý do Topic khoá: `previous_topic` — chưa qua Final Test của Topic trước; `final_test_failed` — trượt lượt 3
 * (BR-20): Final Test khoá, Lesson vẫn học lại được.
 */
export type TopicLockReason = 'previous_topic' | 'final_test_failed';

export interface LessonSummary {
  lessonId: string;
  topicId: string;
  orderIndex: number;
  title: string;
  newWordCount: number;
  /** Bài đang học dở: số câu đã qua / tổng số câu (cùng công thức thanh tiến độ trong bài, UC-06 A1). */
  progress: { passed: number; total: number } | null;
  status: LessonStatus;
  /** Sao tốt nhất của bài, 0–5, do server tính (BR-36). */
  starsEarned: number;
}

export interface TopicFinalTest {
  status: 'locked' | 'available' | 'passed';
  questionCount: number;
  attemptsUsed: number;
  attemptsAllowed: number;
  /** Sao kiếm thêm từ khi khoá / số sao cần để mở thêm 1 lượt (AS-5, lấy từ system_setting). */
  starsEarnedSinceLock: number;
  starsRequiredToUnlock: number;
}

export interface RoadmapTopic {
  topicId: string;
  cefrLevel: CefrLevel;
  name: string;
  orderIndex: number;
  status: TopicStatus;
  lockReason: TopicLockReason | null;
  lessons: LessonSummary[];
  finalTest: TopicFinalTest;
}

export interface Roadmap {
  cefrLevel: CefrLevel;
  topics: RoadmapTopic[];
}
