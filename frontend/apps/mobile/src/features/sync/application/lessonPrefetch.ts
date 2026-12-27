/**
 * Tải sẵn Lesson để học offline (Offline.Prefetch.Download, AVL-1): câu hỏi của Lesson không có trong `GET /sync/pull`
 * mà lấy ở `GET /lessons/{lessonId}`. Sau mỗi lần kéo, chọn các bài chưa xong của Topic đang học và Topic kế tiếp theo
 * thứ tự Lộ trình, bỏ bài đã có trên máy, tối đa `LESSON_PREFETCH_LIMIT` bài mỗi lần.
 */

export const LESSON_PREFETCH_LIMIT = 8;

export interface LocalTopic {
  topicId: string;
  orderIndex: number;
  /** `topic_progress.status`; null khi máy chưa có dòng tiến độ. */
  status: 'available' | 'in_progress' | 'completed' | 'locked' | null;
}

export interface LocalLesson {
  lessonId: string;
  topicId: string;
  orderIndex: number;
  completed: boolean;
}

export interface LocalRoadmap {
  topics: LocalTopic[];
  lessons: LocalLesson[];
}

export function selectLessonsToPrefetch(roadmap: LocalRoadmap, limit = LESSON_PREFETCH_LIMIT): string[] {
  const topics = [...roadmap.topics].sort((a, b) => a.orderIndex - b.orderIndex);
  const current = topics.findIndex((t) => t.status !== 'completed' && t.status !== 'locked');
  if (current < 0) return [];
  const chosen = topics.slice(current, current + 2).map((t) => t.topicId);
  const out: string[] = [];
  for (const topicId of chosen) {
    const lessons = roadmap.lessons.filter((l) => l.topicId === topicId && !l.completed).sort((a, b) => a.orderIndex - b.orderIndex);
    for (const l of lessons) if (out.length < limit) out.push(l.lessonId);
  }
  return out;
}

export interface LessonPrefetchDeps {
  readRoadmap(userId: string): Promise<LocalRoadmap>;
  hasContent(userId: string, lessonId: string): Promise<boolean>;
  /** Tải nội dung và audio; lỗi (vd. bài còn khóa) trả null, không ném. */
  prefetch(userId: string, lessonId: string): Promise<unknown>;
  /** Đổi tài khoản giữa chừng thì dừng tải (không tải bằng token của người khác). */
  isCurrentUser?: (userId: string) => boolean;
}

/**
 * Trả số bài đã tải. Tuần tự để không dồn yêu cầu lên server; mỗi lần gọi tối đa `limit` yêu cầu, kể cả yêu cầu lỗi
 * (bài còn khóa ở Topic kế tiếp), để chu kỳ 5 phút không gọi lại mãi.
 */
export async function prefetchLessons(deps: LessonPrefetchDeps, userId: string, limit = LESSON_PREFETCH_LIMIT): Promise<number> {
  const roadmap = await deps.readRoadmap(userId);
  let attempts = 0;
  let fetched = 0;
  for (const lessonId of selectLessonsToPrefetch(roadmap, Number.MAX_SAFE_INTEGER)) {
    if (attempts >= limit) break;
    if (deps.isCurrentUser && !deps.isCurrentUser(userId)) break;
    if (await deps.hasContent(userId, lessonId).catch(() => false)) continue;
    attempts += 1;
    if ((await deps.prefetch(userId, lessonId).catch(() => null)) !== null) fetched += 1;
  }
  return fetched;
}
