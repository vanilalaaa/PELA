import { createContext, useContext } from 'react';
import type { AudioPlayerPort } from '../core/application/audio';
import type { ImagePickerPort } from '../core/application/image';
import type { AuthUseCases, PasswordResetCodes } from '../features/auth/application';
import type { ChallengeUseCases } from '../features/challenge/application/challengeUseCases';
import type { FinalTestUseCases } from '../features/finalTest/application/finalTestUseCases';
import type { HomeUseCases } from '../features/home/application/homeUseCases';
import type { LeaderboardUseCases } from '../features/gamification/application/leaderboardUseCases';
import type { StreakUseCases } from '../features/streak/application/streakUseCases';
import type { GamificationUseCases } from '../features/gamification/application/gamificationUseCases';
import type { LevelUseCases } from '../features/level/application/levelUseCases';
import type { LessonUseCases } from '../features/lesson/application/lessonUseCases';
import type { ListeningUseCases } from '../features/listening/application/listeningUseCases';
import type { OnboardingUseCases } from '../features/onboarding/application/onboardingUseCases';
import type { PlacementUseCases } from '../features/placement/application/placementUseCases';
import type { ProfileUseCases } from '../features/profile/application/profileUseCases';
import type { AccountUseCases } from '../features/profile/application/accountUseCases';
import type { RoadmapUseCases } from '../features/roadmap/application/roadmapUseCases';
import type { SettingsUseCases } from '../features/settings/application/settingsUseCases';
import type { PushUseCases } from '../features/settings/application/push';
import type { SocialUseCases } from '../features/social/application/socialUseCases';
import type { SyncUseCases } from '../features/sync/application/syncUseCases';
import type { WritingUseCases, WritingDraftUseCases } from '../features/writing/application';

/**
 * Tập use case đã tiêm phụ thuộc, do container.ts dựng. Mỗi tính năng thêm khoá của mình ở bước (c),
 * Presentation chỉ lấy use case từ đây, không import infrastructure.
 */
export interface UseCases {
  auth: AuthUseCases;
  /** Gửi mã khôi phục mật khẩu và thời gian chờ gửi lại (44b, 44c). */
  passwordResetCodes: PasswordResetCodes;
  onboarding: OnboardingUseCases;
  placement: PlacementUseCases;
  home: HomeUseCases;
  roadmap: RoadmapUseCases;
  lesson: LessonUseCases;
  finalTest: FinalTestUseCases;
  challenge: ChallengeUseCases;
  writing: WritingUseCases;
  writingDrafts: WritingDraftUseCases;
  listening: ListeningUseCases;
  profile: ProfileUseCases;
  account: AccountUseCases;
  social: SocialUseCases;
  gamification: GamificationUseCases;
  streak: StreakUseCases;
  leaderboard: LeaderboardUseCases;
  settings: SettingsUseCases;
  /** Thông báo đẩy: đăng ký thiết bị, hỏi quyền, chạm thông báo (UC-27, CI-2). */
  push: PushUseCases;
  sync: SyncUseCases;
  level: LevelUseCases;
  /** Phát audio dùng chung (câu nghe của Lesson, Listening). */
  audio: AudioPlayerPort;
  /** Chọn/chụp ảnh (ảnh đại diện, Profile.Edit.Avatar). */
  imagePicker: ImagePickerPort;
}

export const UseCasesContext = createContext<UseCases | null>(null);

export function useUseCases(): UseCases {
  const value = useContext(UseCasesContext);
  if (!value) throw new Error('useUseCases must be used inside UseCasesProvider');
  return value;
}
