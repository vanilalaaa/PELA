import type { NavigatorScreenParams } from '@react-navigation/native';
import type { MainTabParamList } from './types';

/**
 * Tham số cho `popTo` từ một màn ở stack gốc về một tab. Dùng `popTo`, không `navigate`: React Navigation 7 `navigate`
 * đẩy thêm một `Main` mới lên trên thay vì quay về `Main` đang nằm dưới.
 */
export const toMainTab = (params: NavigatorScreenParams<MainTabParamList>) => ['Main', params] as const;

/**
 * Tham số cho `navigate` khi mở Luyện nghe/Luyện viết từ một màn ở stack gốc (26c "cách khác"): mở stack Luyện tập
 * ngay trên màn hiện tại để Back quay lại đúng màn đó.
 */
export const toPracticeDetour = (screen: 'ListeningTopics' | 'WritingHub') => ['PracticeDetour', { screen }] as const;

/** Từ màn thi lên cấp về "Đổi cấp" đang nằm dưới; dùng với `popTo` cùng lý do như `toMainTab`. */
export const toChangeLevel = () => ['ChangeLevel'] as const;
