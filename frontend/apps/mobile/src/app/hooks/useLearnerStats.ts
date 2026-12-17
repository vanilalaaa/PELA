import { useUseCases } from '../UseCasesContext';
import { useSnapshotResource } from './useSnapshotResource';

export interface LearnerStats {
  starTotal: number;
  currentStreak: number;
}

/**
 * Tổng Sao và streak cho StatPill ở thanh trên (Figma 37, 38). Dùng chung nguồn với Home: `HomeSummary`
 * (API-23, ảnh chụp offline); server tính, màn không tự cộng (BR-23). Chưa có dữ liệu thì null (ẩn pill).
 */
export function useLearnerStats(): LearnerStats | null {
  const { home } = useUseCases();
  const { data } = useSnapshotResource('home', home.snapshots, home.getSummary);
  return data ? { starTotal: data.starTotal, currentStreak: data.currentStreak } : null;
}
