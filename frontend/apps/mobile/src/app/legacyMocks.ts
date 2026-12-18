/**
 * Mock repository KIỂU CŨ (trả domain trực tiếp, không qua HTTP), còn trong bundle production TẠM THỜI cho tới khi từng
 * feature chuyển sang `Api<Feature>Repository` + server giả (`mockWiring.ts`). Chuyển xong feature nào thì xóa dòng đó.
 * Container chỉ lấy mock kiểu cũ qua file này (luật dependency-cruiser).
 */
import type { LearnerStatsPort } from '../core/application/learnerStatsPort';
import type { HomeSummary } from '../features/home/application/types';
import type { KeyValueStore } from '../core/infrastructure/storage/keyValueStore';
import { createMockOnboardingRepository } from '../features/onboarding/infrastructure/MockOnboardingRepository';
import { createMockPlacementRepository } from '../features/placement/infrastructure/MockPlacementRepository';
import { createMockHomeRepository } from '../features/home/infrastructure/MockHomeRepository';
import { createMockRoadmapRepository } from '../features/roadmap/infrastructure/MockRoadmapRepository';
import { createMockLessonRepository } from '../features/lesson/infrastructure/MockLessonRepository';
import { createMockFinalTestRepository } from '../features/finalTest/infrastructure/MockFinalTestRepository';
import { createMockProfileRepository } from '../features/profile/infrastructure/MockProfileRepository';
import { createMockAccountRepository } from '../features/profile/infrastructure/MockAccountRepository';
import { createMockSocialRepository } from '../features/social/infrastructure/MockSocialRepository';
import { createMockGamificationRepository } from '../features/gamification/infrastructure/MockGamificationRepository';
import { createMockSettingsRepository } from '../features/settings/infrastructure/MockSettingsRepository';
import { createMockSyncRepository } from '../features/sync/infrastructure/MockSyncRepository';
import { createMockLevelRepository } from '../features/level/infrastructure/MockLevelRepository';

export interface LegacyMockSession {
  fullName(): string | null;
  /** Username của phiên đăng nhập (`/me`); null = chưa có. */
  username?: () => string | null;
  email(): string | null;
  /** Token sau khi đổi mật khẩu ở mock tài khoản; bỏ trống = token mẫu của mock. */
  newTokens?: () => { accessToken: string; refreshToken: string };
  /** Tổng sao và streak dùng chung của server giả; bỏ trống = chỉ số mẫu. */
  stats?: LearnerStatsPort;
  /** Kịch bản dev `lesson.incomplete` đang bật. */
  lessonIncomplete?: () => boolean;
  /** Thử thách hôm nay của server giả, để thẻ ở Trang chủ khớp Practice Hub. */
  todayChallenge?: () => Promise<Pick<HomeSummary, 'challenge' | 'dueReviewCount'> | null>;
}

export function createLegacyMocks(mockStore: KeyValueStore, session: LegacyMockSession) {
  return {
    onboarding: () => createMockOnboardingRepository(mockStore),
    placement: () => createMockPlacementRepository(mockStore),
    home: () => createMockHomeRepository(mockStore, session.stats, session.todayChallenge),
    roadmap: () => createMockRoadmapRepository(mockStore),
    lesson: () => createMockLessonRepository(mockStore, session.stats, session.lessonIncomplete),
    finalTest: () => createMockFinalTestRepository(mockStore),
    profile: () => createMockProfileRepository(mockStore, session.fullName, session.stats, session.username),
    account: () => createMockAccountRepository(mockStore, session.email, session.newTokens),
    social: () => createMockSocialRepository(mockStore),
    gamification: () => createMockGamificationRepository(mockStore),
    settings: createMockSettingsRepository,
    sync: createMockSyncRepository,
    level: () => createMockLevelRepository(mockStore, session.email),
  };
}
