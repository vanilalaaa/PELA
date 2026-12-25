import type { SnapshotStore } from '../../../core/application/snapshot';
import type { HomeRepository } from './HomeRepository';
import type { HomeSummary, Ratio, SkillKey, TodayChallenge } from './types';

/** Phần trăm làm tròn, chặn 0–100; tổng 0 → 0. */
export function percent(ratio: Ratio): number {
  if (ratio.total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((ratio.done / ratio.total) * 100)));
}

const SKILL_ORDER: readonly SkillKey[] = ['vocabulary', 'listening', 'writing'];

/** Phần trăm tổng quan trên Home: đọc `overall` server trả (API-79); null (ẩn vòng tiến độ) khi không có. */
export function overallPercent(summary: Pick<HomeSummary, 'overall'>): number | null {
  const o = summary.overall;
  return o && o.total > 0 ? percent(o) : null;
}

/**
 * Tiến độ tổng quan của một Lộ trình đang xem (tiêu đề 17 Roadmap): Topic đã hoàn thành ÷ Topic của cấp hiện tại, đếm theo
 * trạng thái server trả, cùng công thức `overall` của `/home/summary`. Không có Lộ trình, Lộ trình của cấp khác hoặc cấp chưa
 * có Topic thì null. Home dùng `overallPercent`.
 */
export function overallProgress(
  summary: Pick<HomeSummary, 'cefrLevel'>,
  roadmap: { cefrLevel: string; topics: readonly { status: string }[] } | null,
): Ratio | null {
  if (!roadmap || roadmap.cefrLevel !== summary.cefrLevel || roadmap.topics.length === 0) return null;
  return { done: roadmap.topics.filter((t) => t.status === 'completed').length, total: roadmap.topics.length };
}

/** Kỹ năng hiển thị trên Home: bỏ kỹ năng chưa có nội dung ở cấp (SRS 4.2.3), giữ thứ tự Từ vựng, Nghe, Viết. */
export function visibleSkills(summary: HomeSummary): { key: SkillKey; percent: number }[] {
  return SKILL_ORDER.flatMap((key) => {
    const r = summary.skills[key];
    return r && r.total > 0 ? [{ key, percent: percent(r) }] : [];
  });
}

export type ChallengeCard =
  | { state: 'start'; type: TodayChallenge['type']; questionCount: number; dueCount: number; maxStars: number }
  | { state: 'resume'; type: TodayChallenge['type']; remaining: number; progress: number; maxStars: number }
  | { state: 'done'; type: TodayChallenge['type']; starsEarned: number; maxStars: number };

/** Nội dung thẻ thử thách hôm nay (GAP-9 khi đã xong). Không tính sao, chỉ đọc số server trả. */
export function challengeCard(summary: HomeSummary): ChallengeCard | null {
  const c = summary.challenge;
  if (!c) return null;
  if (c.status === 'completed') return { state: 'done', type: c.type, starsEarned: c.starsEarned ?? 0, maxStars: c.maxStars };
  if (c.status === 'in_progress' && c.answeredCount > 0) {
    const total = Math.max(c.questionCount, 1);
    return {
      state: 'resume',
      type: c.type,
      remaining: Math.max(c.questionCount - c.answeredCount, 0),
      progress: Math.min(c.answeredCount / total, 1),
      maxStars: c.maxStars,
    };
  }
  return {
    state: 'start',
    type: c.type,
    questionCount: c.questionCount,
    dueCount: Math.min(Math.max(summary.dueReviewCount, 0), c.questionCount),
    maxStars: c.maxStars,
  };
}

export type DayPart = 'morning' | 'afternoon' | 'evening';

/** Buổi theo giờ máy: 5–11 sáng, 12–17 chiều, còn lại tối. */
export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/** Dạng lưu ảnh chụp; dữ liệu hỏng → null. */
export function parseHomeSummary(raw: unknown): HomeSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<HomeSummary>;
  if (typeof s.cefrLevel !== 'string' || typeof s.starTotal !== 'number' || !s.skills || typeof s.skills !== 'object' || s.challenge === undefined) return null;
  // Ảnh chụp lưu trước API-79 không có `overall`: coi là null (ẩn vòng tiến độ tới lần tải mới), không tính lại.
  const o = s.overall as Partial<Ratio> | null | undefined;
  const overall = o && typeof o.done === 'number' && typeof o.total === 'number' ? { done: o.done, total: o.total } : null;
  return { ...(s as HomeSummary), overall };
}

export interface HomeUseCases {
  getSummary(): Promise<HomeSummary>;
  snapshots: SnapshotStore<HomeSummary>;
}

export function createHomeUseCases(repo: HomeRepository, snapshots: SnapshotStore<HomeSummary>): HomeUseCases {
  return { getSummary: () => repo.getSummary(), snapshots };
}
