import { create } from 'zustand';

/**
 * Biến thể dữ liệu học của mock Home/Roadmap, chọn ở DevUiKit (chỉ bản dev) để thử các trạng thái:
 * thử thách chưa làm / làm dở / đã xong, Chủ nhật (Weekly, không có Nghe), Topic 2 học xong chờ Final Test,
 * Final Test bị khoá (BR-20).
 */
export type LearningVariant = 'dailyNew' | 'dailyResume' | 'dailyDone' | 'weekly' | 'finalTestReady' | 'finalTestLocked';

export const LEARNING_VARIANTS: readonly LearningVariant[] = ['dailyNew', 'dailyResume', 'dailyDone', 'weekly', 'finalTestReady', 'finalTestLocked'];

interface DevLearningVariant {
  variant: LearningVariant;
  setVariant: (variant: LearningVariant) => void;
}

export const useDevLearningVariant = create<DevLearningVariant>((set) => ({
  variant: 'dailyNew',
  setVariant: (variant) => set({ variant }),
}));
