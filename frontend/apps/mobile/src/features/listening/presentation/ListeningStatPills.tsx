import React from 'react';
import { StatPill } from '../../../core/ui/components';
import type { LearnerStats } from '../../../app/hooks/useLearnerStats';

/** Sao và streak ở thanh trên (Figma 37). Số lấy từ HomeSummary (API-23), chưa có dữ liệu thì không hiện. */
export function ListeningStatPills({ stats }: { stats: LearnerStats | null }) {
  if (!stats) return null;
  return (
    <>
      <StatPill kind="star" value={stats.starTotal} bare testID="listening-stat-star" />
      <StatPill kind="streak" value={stats.currentStreak} bare testID="listening-stat-streak" />
    </>
  );
}
