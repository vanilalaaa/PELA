/**
 * Mock repository KIỂU CŨ (trả domain trực tiếp, không qua HTTP), còn trong bundle production TẠM THỜI cho tới khi từng
 * feature chuyển sang `Api<Feature>Repository` + server giả (`mockWiring.ts`). Chuyển xong feature nào thì xóa dòng đó.
 * Container chỉ lấy mock kiểu cũ qua file này (luật dependency-cruiser).
 */
import type { KeyValueStore } from '../core/infrastructure/storage/keyValueStore';
import { createMockWritingRepository } from '../features/writing/infrastructure/MockWritingRepository';
import { createMockOnboardingRepository } from '../features/onboarding/infrastructure/MockOnboardingRepository';
import { createMockPlacementRepository } from '../features/placement/infrastructure/MockPlacementRepository';
import { createMockHomeRepository } from '../features/home/infrastructure/MockHomeRepository';
import { createMockRoadmapRepository } from '../features/roadmap/infrastructure/MockRoadmapRepository';
import { createMockLessonRepository } from '../features/lesson/infrastructure/MockLessonRepository';
import { createMockFinalTestRepository } from '../features/finalTest/infrastructure/MockFinalTestRepository';
import { createMockChallengeRepository } from '../features/challenge/infrastructure/MockChallengeRepository';
import { createMockListeningRepository } from '../features/listening/infrastructure/MockListeningRepository';
import { createMockProfileRepository } from '../features/profile/infrastructure/MockProfileRepository';
import { createMockAccountRepository } from '../features/profile/infrastructure/MockAccountRepository';
import { createMockSocialRepository } from '../features/social/infrastructure/MockSocialRepository';
import { createMockGamificationRepository } from '../features/gamification/infrastructure/MockGamificationRepository';
import { createMockSettingsRepository } from '../features/settings/infrastructure/MockSettingsRepository';
import { createMockSyncRepository } from '../features/sync/infrastructure/MockSyncRepository';
import { createMockLevelRepository } from '../features/level/infrastructure/MockLevelRepository';

export interface LegacyMockSession {
  fullName(): string | null;
  email(): string | null;
  /** Token sau khi đổi mật khẩu ở mock tài khoản; bỏ trống = token mẫu của mock. */
  newTokens?: () => { accessToken: string; refreshToken: string };
}

export function createLegacyMocks(mockStore: KeyValueStore, session: LegacyMockSession) {
  return {
    writing: createMockWritingRepository,
    onboarding: () => createMockOnboardingRepository(mockStore),
    placement: () => createMockPlacementRepository(mockStore),
    home: () => createMockHomeRepository(mockStore),
    roadmap: () => createMockRoadmapRepository(mockStore),
    lesson: () => createMockLessonRepository(mockStore),
    finalTest: () => createMockFinalTestRepository(mockStore),
    challenge: createMockChallengeRepository,
    listening: createMockListeningRepository,
    profile: () => createMockProfileRepository(mockStore, session.fullName),
    account: () => createMockAccountRepository(mockStore, session.email, session.newTokens),
    social: () => createMockSocialRepository(mockStore),
    gamification: () => createMockGamificationRepository(mockStore),
    settings: createMockSettingsRepository,
    sync: createMockSyncRepository,
    level: () => createMockLevelRepository(mockStore, session.email),
  };
}
