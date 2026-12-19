import type { PathConfig } from '@react-navigation/native';
import type { PracticeStackParamList } from './types';

/**
 * Liên kết sâu của stack Luyện tập; đường dẫn giữ như khi còn ở stack gốc. PracticeHome luôn nằm dưới để Back từ liên kết
 * sâu về đúng hub. Khai báo riêng vì kiểu lồng nhiều tầng của React Navigation không suy ra được `initialRouteName`.
 */
export const practiceLinking: PathConfig<PracticeStackParamList> = {
  initialRouteName: 'PracticeHome',
  screens: { PracticeHome: 'practice', WritingResult: 'writing/result/:submissionId' },
};
